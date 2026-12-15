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
    model mid-experiment; refusals are recorded as outcomes (stop_reason == "refusal")."""
    provider = "anthropic"

    def __init__(self, model: str, max_tokens: int = 1024, effort: str | None = "low"):
        import anthropic  # lazy: only when a live run is approved
        self.client = anthropic.Anthropic()
        self.model, self.max_tokens, self.effort = model, max_tokens, effort

    def call(self, rec: InferenceRecord, prompt: str, tools: list[dict]) -> InferenceRecord:
        kw: dict[str, Any] = {"model": self.model, "max_tokens": self.max_tokens, "tools": _anthropic_tools(tools),
                              "tool_choice": {"type": "auto"}, "messages": [{"role": "user", "content": prompt}]}
        if self.effort:
            kw["output_config"] = {"effort": self.effort}
        rec.params = {k: v for k, v in kw.items() if k not in ("tools", "messages")}
        t0 = time.perf_counter()
        try:
            r = self.client.messages.create(**kw)
        except Exception as e:  # recorded, never replaced by a mock
            rec.error, rec.latency_s = f"{type(e).__name__}: {e}", time.perf_counter() - t0
            return rec
        rec.latency_s = time.perf_counter() - t0
        rec.request_id = getattr(r, "_request_id", None) or getattr(r, "id", None)
        rec.stop_reason = r.stop_reason
        rec.raw_response = r.model_dump(mode="json")
        u = r.usage
        rec.input_tokens, rec.output_tokens = u.input_tokens, u.output_tokens
        rec.cache_read_tokens = getattr(u, "cache_read_input_tokens", None)
        rec.cache_write_tokens = getattr(u, "cache_creation_input_tokens", None)
        if r.stop_reason != "refusal":
            for b in r.content:
                if b.type == "tool_use":
                    rec.selected_tools.append(b.name); rec.arguments.append(b.input)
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
