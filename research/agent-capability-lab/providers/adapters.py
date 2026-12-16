"""Provider adapters for controlled tool-selection inference (E08-E10). NOT run without approval.

Each adapter sends one request (prompt + tool definitions) and returns a normalized record with the
raw response, selected tools, generated arguments, API-reported usage, latency, request id and
errors. Official SDKs are imported lazily (`pip install -e .[inference]`); local OpenAI-compatible
servers (vLLM, llama.cpp, Ollama's /v1) use plain HTTP. No adapter retries a request silently, and
no adapter ever substitutes a fabricated response for a failed call.
"""
from __future__ import annotations

import json
import os
import time
from dataclasses import asdict, dataclass, field
from typing import Any


@dataclass
class InferenceRecord:
    provider: str
    model: str
    params: dict
    task_id: str
    experiment: str
    condition: str
    tool_names: list[str]
    tool_order_seed: int | None
    request_id: str | None = None
    raw_response: Any = None
    selected_tools: list[str] = field(default_factory=list)
    arguments: list[dict] = field(default_factory=list)
    stop_reason: str | None = None
    input_tokens: int | None = None
    output_tokens: int | None = None
    cache_read_tokens: int | None = None
    cache_write_tokens: int | None = None
    latency_s: float | None = None
    error: str | None = None
    retries: int = 0
    pricing_assumption: dict | None = None
    record_type: str = "actual_inference"   # vs "dry_run" / "fixture"
    exp: str | None = None
    target: str | None = None
    name_map: dict = field(default_factory=dict)   # shown tool name -> original tool name
    turns: list[dict] = field(default_factory=list)  # per-request request id, stop reason and usage
    stop_details: Any = None
    retry_log: list[str] = field(default_factory=list)
    meta: dict = field(default_factory=dict)

    def to_json(self) -> dict:
        return asdict(self)


def _anthropic_tools(tools: list[dict]) -> list[dict]:
    return [{"name": t["name"], "description": t.get("description") or "", "input_schema": t.get("input_schema") or {"type": "object", "properties": {}}} for t in tools]


def _openai_tools(tools: list[dict]) -> list[dict]:
    return [{"type": "function", "function": {"name": t["name"], "description": t.get("description") or "",
                                              "parameters": t.get("input_schema") or {"type": "object", "properties": {}}}} for t in tools]


class AnthropicAdapter:
    """Claude via the official `anthropic` SDK. tool_choice stays "auto" (forced choice is rejected on
    current models). Server-side model fallbacks are deliberately OFF: a fallback would change the
    model mid-experiment; refusals are recorded as outcomes (stop_reason == "refusal"). The SDK's own
    retries are disabled; rate-limit, overload, server and connection errors are retried here with
    backoff, and every retry is written to the record (`retries`, `retry_log`)."""
    provider = "anthropic"
    MAX_ATTEMPTS = 6

    def __init__(self, model: str, max_tokens: int = 4096, effort: str | None = "low", client=None):
        if client is None:
            import anthropic  # lazy: only when a live run is approved
            client = anthropic.Anthropic(max_retries=0, timeout=120.0)
        self.client = client
        self.model, self.max_tokens, self.effort = model, max_tokens, effort

    def _kw(self, tools: list[dict], messages: list) -> dict:
        kw: dict[str, Any] = {"model": self.model, "max_tokens": self.max_tokens, "tools": tools,
                              "tool_choice": {"type": "auto"}, "messages": messages}
        if self.effort:
            kw["output_config"] = {"effort": self.effort}
        return kw

    def _create(self, rec: InferenceRecord, kw: dict):
        try:
            import anthropic
            retryable: tuple = (anthropic.RateLimitError, anthropic.OverloadedError, anthropic.InternalServerError,
                                anthropic.APIConnectionError, anthropic.APITimeoutError, anthropic.ServiceUnavailableError)
        except ImportError:  # test doubles
            retryable = ()
        for attempt in range(self.MAX_ATTEMPTS):
            try:
                return self.client.messages.create(**kw)
            except retryable as e:
                if attempt == self.MAX_ATTEMPTS - 1:
                    raise
                ra = getattr(getattr(e, "response", None), "headers", {}) or {}
                try:
                    wait_s = float(ra.get("retry-after")) if ra.get("retry-after") else min(60.0, 2.0 * 2 ** attempt)
                except (TypeError, ValueError):
                    wait_s = min(60.0, 2.0 * 2 ** attempt)
                rec.retries += 1
                rec.retry_log.append(f"{type(e).__name__}: {str(e)[:200]} (waited {wait_s:.0f}s)")
                time.sleep(wait_s)

    def _absorb(self, rec: InferenceRecord, r) -> None:
        u = r.usage
        turn = {"request_id": getattr(r, "_request_id", None) or getattr(r, "id", None), "stop_reason": r.stop_reason,
                "input_tokens": u.input_tokens, "output_tokens": u.output_tokens,
                "cache_read_tokens": getattr(u, "cache_read_input_tokens", None) or 0,
                "cache_write_tokens": getattr(u, "cache_creation_input_tokens", None) or 0}
        rec.turns.append(turn)
        rec.request_id = turn["request_id"] if rec.request_id is None else rec.request_id
        rec.stop_reason = r.stop_reason
        sd = getattr(r, "stop_details", None)
        rec.stop_details = sd.model_dump(mode="json") if hasattr(sd, "model_dump") else sd
        rec.input_tokens = (rec.input_tokens or 0) + (u.input_tokens or 0)
        rec.output_tokens = (rec.output_tokens or 0) + (u.output_tokens or 0)
        rec.cache_read_tokens = (rec.cache_read_tokens or 0) + turn["cache_read_tokens"]
        rec.cache_write_tokens = (rec.cache_write_tokens or 0) + turn["cache_write_tokens"]

    @staticmethod
    def _tool_uses(r) -> list:
        return [] if r.stop_reason == "refusal" else [b for b in r.content if getattr(b, "type", None) == "tool_use"]

    def call(self, rec: InferenceRecord, prompt: str, tools: list[dict]) -> InferenceRecord:
        kw = self._kw(tools, [{"role": "user", "content": prompt}])
        rec.params = {k: v for k, v in kw.items() if k not in ("tools", "messages")}
        t0 = time.perf_counter()
        try:
            r = self._create(rec, kw)
        except Exception as e:  # recorded, never replaced by a mock
            rec.error, rec.latency_s = f"{type(e).__name__}: {e}", time.perf_counter() - t0
            return rec
        rec.latency_s = time.perf_counter() - t0
        rec.raw_response = r.model_dump(mode="json")
        self._absorb(rec, r)
        for b in self._tool_uses(r):
            rec.selected_tools.append(b.name); rec.arguments.append(b.input)
        return rec

    def call_dynamic(self, rec: InferenceRecord, prompt: str, tools: list[dict], expand) -> InferenceRecord:
        """Turn 1 offers the shortlist plus the meta-tool. If the model calls the meta-tool first, the
        expansion's tools are added and turn 2 is sent with the full turn-1 content passed back
        unchanged. One expansion at most; a second meta-tool call is recorded as no selection."""
        meta_name = tools[-1]["name"]
        messages: list = [{"role": "user", "content": prompt}]
        rec.params = {k: v for k, v in self._kw(tools, messages).items() if k not in ("tools", "messages")} | {"protocol": "dynamic"}
        t0 = time.perf_counter()
        raws = []
        try:
            r1 = self._create(rec, self._kw(tools, messages))
            raws.append(r1.model_dump(mode="json")); self._absorb(rec, r1)
            uses = self._tool_uses(r1)
            if uses and uses[0].name == meta_name:
                q = (uses[0].input or {}).get("query", "")
                add_defs, add_map = expand(q)
                rec.meta = {"expanded": True, "query": q, "added": list(add_map.values())}
                rec.name_map = {**rec.name_map, **add_map}
                results = [{"type": "tool_result", "tool_use_id": b.id,
                            "content": (f"Added tools: {', '.join(d['name'] for d in add_defs)}. They are now available."
                                        if b.name == meta_name else "Not executed in this experiment.")} for b in uses]
                messages = messages + [{"role": "assistant", "content": r1.content}, {"role": "user", "content": results}]
                tools2 = tools + add_defs
                rec.tool_names = [t["name"] for t in tools2]
                r2 = self._create(rec, self._kw(tools2, messages))
                raws.append(r2.model_dump(mode="json")); self._absorb(rec, r2)
                uses = self._tool_uses(r2)
                if uses and uses[0].name == meta_name:
                    rec.meta["meta_called_again"] = True
                    uses = []
            else:
                rec.meta = {"expanded": False}
            for b in uses:
                if b.name != meta_name:
                    rec.selected_tools.append(b.name); rec.arguments.append(b.input)
        except Exception as e:  # recorded, never replaced by a mock
            rec.error = f"{type(e).__name__}: {e}"
        rec.latency_s = time.perf_counter() - t0
        rec.raw_response = raws
        return rec


class OpenAIAdapter:
    provider = "openai"

    def __init__(self, model: str, max_tokens: int = 1024):
        import openai
        self.client = openai.OpenAI()
        self.model, self.max_tokens = model, max_tokens

    def call(self, rec: InferenceRecord, prompt: str, tools: list[dict]) -> InferenceRecord:
        kw = {"model": self.model, "max_completion_tokens": self.max_tokens, "tools": _openai_tools(tools), "tool_choice": "auto",
              "messages": [{"role": "user", "content": prompt}]}
        rec.params = {k: v for k, v in kw.items() if k not in ("tools", "messages")}
        t0 = time.perf_counter()
        try:
            r = self.client.chat.completions.create(**kw)
        except Exception as e:
            rec.error, rec.latency_s = f"{type(e).__name__}: {e}", time.perf_counter() - t0
            return rec
        return _parse_openai(rec, r.model_dump(mode="json"), time.perf_counter() - t0)


class OpenAICompatibleAdapter:
    """Local or self-hosted OpenAI-compatible chat endpoint (e.g. http://127.0.0.1:11434/v1 for Ollama)."""
    provider = "openai_compatible"

    def __init__(self, model: str, base_url: str, max_tokens: int = 1024, seed: int | None = 0):
        import requests
        if not base_url.startswith(("http://127.0.0.1", "http://localhost")) and not os.environ.get("ACL_ALLOW_REMOTE_COMPAT"):
            raise ValueError("refusing a non-local OpenAI-compatible endpoint without ACL_ALLOW_REMOTE_COMPAT=1")
        self.s, self.model, self.base, self.max_tokens, self.seed = requests.Session(), model, base_url.rstrip("/"), max_tokens, seed

    def call(self, rec: InferenceRecord, prompt: str, tools: list[dict]) -> InferenceRecord:
        body = {"model": self.model, "max_tokens": self.max_tokens, "tools": _openai_tools(tools), "tool_choice": "auto",
                "messages": [{"role": "user", "content": prompt}], "seed": self.seed, "temperature": 0}
        rec.params = {k: v for k, v in body.items() if k not in ("tools", "messages")}
        t0 = time.perf_counter()
        try:
            r = self.s.post(f"{self.base}/chat/completions", json=body, timeout=300)
            r.raise_for_status()
            data = r.json()
        except Exception as e:
            rec.error, rec.latency_s = f"{type(e).__name__}: {e}", time.perf_counter() - t0
            return rec
        return _parse_openai(rec, data, time.perf_counter() - t0)


def _parse_openai(rec: InferenceRecord, data: dict, latency: float) -> InferenceRecord:
    rec.latency_s, rec.raw_response, rec.request_id = latency, data, data.get("id")
    ch = (data.get("choices") or [{}])[0]
    rec.stop_reason = ch.get("finish_reason")
    for tc in (ch.get("message") or {}).get("tool_calls") or []:
        fn = tc.get("function") or {}
        rec.selected_tools.append(fn.get("name"))
        try:
            rec.arguments.append(json.loads(fn.get("arguments") or "{}"))
        except json.JSONDecodeError:
            rec.arguments.append({"_unparseable": fn.get("arguments")})
    u = data.get("usage") or {}
    rec.input_tokens, rec.output_tokens = u.get("prompt_tokens"), u.get("completion_tokens")
    rec.cache_read_tokens = (u.get("prompt_tokens_details") or {}).get("cached_tokens")
    return rec


ADAPTERS = {"anthropic": AnthropicAdapter, "openai": OpenAIAdapter, "openai_compatible": OpenAICompatibleAdapter}
