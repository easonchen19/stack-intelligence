"""MCP-Atlas normalization: tasks, exposure (enabled tools), reference invocations, claims,
inferred value-flow dependencies, and the 36 benchmark-harness server identities.

The public release has no explicit dependency field. A dependency edge i -> j is recorded only
when a string argument value of call j (length >= 4, not present in the prompt) occurs verbatim
in the output text of an earlier call i. These edges are labelled `inferred_value_flow`.
"""
from __future__ import annotations

import ast
import glob
import json
import re
from typing import Any

import polars as pl

from common.paths import RAW, ROOT
from ingestion.config import source
from .common import norm_package, norm_repo, sha, split_versioned_npm

# From scaleapi/mcp-atlas services/mcp_eval/extract_mcp_servers_per_task.py: trajectory names that
# the harness renamed before building ENABLED_TOOLS.
HARNESS_RENAMES = {
    "brave_brave_web_search": "brave-search_brave_web_search",
    "MongoDB_aggregate": "mongodb_aggregate",
    "MongoDB_collection-schema": "mongodb_collection-schema",
    "MongoDB_count": "mongodb_count",
    "MongoDB_find": "mongodb_find",
    "MongoDB_list-collections": "mongodb_list-collections",
    "MongoDB_list-databases": "mongodb_list-databases",
}


def harness_servers() -> list[dict[str, Any]]:
    src = source("mcp_atlas")
    commit = src["harness_repo"]["commit"]
    repo_dir = glob.glob(str(RAW / "repos" / f"scaleapi_mcp-atlas@{commit[:12]}"))[0]
    cfg = json.load(open(f"{repo_dir}/services/agent-environment/src/agent_environment/mcp_server_template.json"))
    out = []
    for key, spec in cfg["mcpServers"].items():
        cmd, args = spec.get("command"), [a for a in spec.get("args", []) if a != "-y"]
        pkg, ver, repo, git_commit = None, None, None, None
        first = args[0] if args else ""
        if cmd == "npx" and first.startswith("https://github.com/"):
            repo = norm_repo(first.split("#")[0]); git_commit = first.split("#")[1] if "#" in first else None
        elif cmd == "npx":
            name, ver = split_versioned_npm(first); pkg = norm_package("npm", name)
        elif cmd == "uvx":
            spec_str = args[args.index("--from") + 1] if "--from" in args else first
            if spec_str.startswith("git+https://github.com/"):
                url = spec_str[4:]
                repo = norm_repo(url.split("@")[0]); git_commit = url.split("@")[1] if "@" in url else None
            else:
                name, _, ver = spec_str.partition("==")
                pkg = norm_package("pypi", name); ver = ver or None
        out.append({"server_key": key, "command": cmd, "package_key": pkg, "package_version": ver,
                    "repository": repo, "git_commit": git_commit,
                    "required_env": sorted((spec.get("env") or {}).keys()),
                    "harness_commit": commit})
    return out


def split_tool(name: str, keys: list[str]) -> tuple[str | None, str]:
    for k in sorted(keys, key=len, reverse=True):
        if name.startswith(k + "_"):
            return k, name[len(k) + 1:]
    return None, name


def split_tool_any(name: str, keys: list[str]) -> tuple[str, str, bool]:
    """Harness key when one matches; otherwise the prefix before the first underscore."""
    k, up = split_tool(name, keys)
    if k:
        return k, up, True
    pre, _, rest = name.partition("_")
    return pre, rest, False


def _strings(v: Any, out: list[str]) -> None:
    if isinstance(v, str):
        out.append(v)
    elif isinstance(v, dict):
        for x in v.values():
            _strings(x, out)
    elif isinstance(v, list):
        for x in v:
            _strings(x, out)
    elif isinstance(v, (int, float)) and not isinstance(v, bool) and abs(v) >= 1000:
        out.append(str(v))


def _text(content: Any) -> str:
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        return "\n".join(str(c.get("text", "")) if isinstance(c, dict) else str(c) for c in content)
    return "" if content is None else str(content)


def parse_claims(raw: str) -> tuple[list[str], str]:
    try:
        v = ast.literal_eval(raw)
        if isinstance(v, list):
            return [str(x) for x in v], "python_literal"
    except Exception:
        pass
    try:
        v = json.loads(raw)
        if isinstance(v, list):
            return [str(x) for x in v], "json"
    except Exception:
        pass
    # Fallback: split a list-looking string on quote-comma-quote boundaries; flagged for review.
    body = raw.strip()[1:-1] if raw.strip().startswith("[") else raw
    parts = [p.strip().strip("'\"") for p in re.split(r"""['"]\s*,\s*['"]""", body) if p.strip()]
    return parts, "fallback_split"


def build() -> dict[str, pl.DataFrame]:
    src = source("mcp_atlas")
    path = glob.glob(str(RAW / "mcp_atlas" / src["revision"] / "MCP-Atlas.parquet"))[0]
    df = pl.read_parquet(path)
    servers = harness_servers()
    keys = [s["server_key"] for s in servers]
    tasks, exposure, calls, deps, claims_rows = [], [], [], [], []
    for row_idx, r in enumerate(df.iter_rows(named=True)):
        tid = r["TASK"]
        enabled_raw = json.loads(r["ENABLED_TOOLS"])
        # 5 public tasks list some entries as {"name", "requiredParams", "optionalParams"} objects.
        enabled = [e["name"] if isinstance(e, dict) else e for e in enabled_raw]
        n_object_entries = sum(isinstance(e, dict) for e in enabled_raw)
        enabled_set = set(enabled)
        claims, claims_method = parse_claims(r["GTFA_CLAIMS"])
        traj = json.loads(r["TRAJECTORY"])
        prompt = r["PROMPT"]
        outputs: dict[str, str] = {}
        task_calls = []
        order = 0
        for msg_i, m in enumerate(traj):
            if m.get("role") == "assistant":
                tcs = m.get("tool_calls") or []
                for j, tc in enumerate(tcs):
                    fn = tc.get("function") or {}
                    raw_name = fn.get("name") or ""
                    mapped = HARNESS_RENAMES.get(raw_name, raw_name)
                    skey, upstream = split_tool(mapped, keys)
                    arg_text = fn.get("arguments") or "{}"
                    try:
                        args = json.loads(arg_text); args_status = "json"
                    except Exception:
                        args, args_status = None, "invalid_json"
                    task_calls.append({
                        "task_id": tid, "call_order": order, "message_index": msg_i, "parallel_index": j,
                        "parallel_group_size": len(tcs), "call_id": tc.get("id"), "tool_name_raw": raw_name,
                        "tool_name": mapped, "renamed_by_harness_map": raw_name != mapped,
                        "server_key": skey, "upstream_tool_name": upstream,
                        "in_enabled_raw": raw_name in enabled_set, "in_enabled": mapped in enabled_set,
                        "arguments_json": json.dumps(args, sort_keys=True, ensure_ascii=False) if args is not None else arg_text,
                        "arguments_status": args_status, "n_arguments": len(args) if isinstance(args, dict) else None,
                        "argument_bytes": len(arg_text.encode()), "_args": args,
                    })
                    order += 1
            elif m.get("role") == "tool":
                outputs[m.get("tool_call_id")] = _text(m.get("content"))
        prompt_l = prompt.lower()
        for c in task_calls:
            out = outputs.get(c["call_id"])
            c["has_output"] = out is not None
            c["output_bytes"] = len(out.encode()) if out is not None else None
            c["output_error_signal"] = bool(out) and bool(re.match(r"\s*(error|failed|exception|traceback)\b", out, re.I))
        for j, cj in enumerate(task_calls):
            vals: list[str] = []
            _strings(cj.pop("_args"), vals)
            vals = [v for v in vals if len(v) >= 4 and v.lower() not in prompt_l]
            for i in range(j):
                ci = task_calls[i]
                out = outputs.get(ci["call_id"]) or ""
                hits = [v for v in vals if v in out]
                if hits:
                    deps.append({"task_id": tid, "from_call": ci["call_order"], "to_call": cj["call_order"],
                                 "from_tool": ci["tool_name"], "to_tool": cj["tool_name"],
                                 "evidence_value_sha256": sha(hits[0])[:16], "n_values": len(hits),
                                 "dependency_type": "inferred_value_flow"})
        calls.extend(task_calls)
        for pos, t in enumerate(enabled):
            sk, up, in_h = split_tool_any(t, keys)
            exposure.append({"task_id": tid, "tool_name": t, "position": pos, "server_key": sk,
                             "upstream_tool_name": up, "server_in_harness": in_h})
        for ci, cl in enumerate(claims):
            claims_rows.append({"task_id": tid, "claim_index": ci, "claim": cl, "parse_method": claims_method})
        ref_tools = {c["tool_name"] for c in task_calls}
        tasks.append({
            "task_id": tid, "source_row": row_idx, "cohort": "mcp_atlas", "prompt": prompt,
            "prompt_sha256": sha(prompt), "n_enabled_tools": len(enabled_set), "n_enabled_listed": len(enabled),
            "n_reference_calls": len(task_calls), "n_unique_reference_tools": len(ref_tools),
            "n_reference_servers": len({c["server_key"] for c in task_calls}),
            "n_claims": len(claims), "claims_parse_method": claims_method,
            "n_reference_tools_not_enabled": len({c["tool_name"] for c in task_calls if not c["in_enabled"]}),
            "n_enabled_object_entries": n_object_entries,
        })
    tdf = pl.DataFrame(tasks)
    return {
        "atlas_tasks": tdf,
        "atlas_exposure": pl.DataFrame(exposure),
        "reference_invocations": pl.DataFrame(calls),
        "atlas_dependencies": pl.DataFrame(deps) if deps else pl.DataFrame(schema={"task_id": pl.Utf8}),
        "atlas_claims": pl.DataFrame(claims_rows),
        "atlas_harness_servers": pl.DataFrame(servers),
    }
