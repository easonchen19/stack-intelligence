"""Per-source loaders. Each returns standardized server records, server identifiers and tool
records as lists of dicts. Nothing here modifies raw files.

observation_type values
  servers:  registry_listing | introspection_attempt | directory_listing | history_index | benchmark_harness
  tools:    introspected | third_party_reported | documentation_extracted | benchmark_enabled_name
"""
from __future__ import annotations

import ast
import glob
import gzip
import json
from datetime import datetime, timezone
from typing import Any, Iterator

import duckdb

from common.paths import RAW
from ingestion.config import source
from .common import (endpoint_host, norm_endpoint, norm_package, norm_repo, parse_schema,
                     provider_from, split_versioned_npm)


def _one(pattern: str) -> str:
    hits = glob.glob(str(RAW / pattern))
    if len(hits) != 1:
        raise FileNotFoundError(f"expected exactly one file for {pattern}, found {len(hits)}")
    return hits[0]


def _ts(epoch: Any) -> str | None:
    if epoch in (None, ""):
        return None
    return datetime.fromtimestamp(int(epoch), tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _iso(v: Any) -> str | None:
    if v in (None, ""):
        return None
    return str(v)


def server(source_id: str, revision: str, native_key: str, otype: str, **kw: Any) -> dict[str, Any]:
    rec = {"server_record_id": f"{source_id}:{native_key}", "source_id": source_id, "source_revision": revision,
           "native_key": native_key, "observation_type": otype, "name": None, "registry_name": None,
           "version": None, "package_key": None, "package_version": None, "repository": None, "endpoint": None,
           "endpoint_host": None, "transport": None, "status": None, "requires_auth": None, "tool_count": None,
           "observed_at": None, "description": None, "delisted": None, "is_latest": None}
    rec.update(kw)
    prov, method = provider_from(rec["registry_name"], rec["repository"], rec["package_key"], rec["endpoint_host"],
                                 kw.pop("_publisher", None) if "_publisher" in kw else None)
    rec.pop("_publisher", None)
    rec["provider_id"], rec["provider_method"] = prov, method
    return rec


def ident(server_record_id: str, key_type: str, value: str | None, version: str | None = None):
    if value:
        return {"server_record_id": server_record_id, "key_type": key_type, "key_value": value, "key_version": version}
    return None


def tool(source_id: str, revision: str, server_record_id: str, native_key: str, otype: str, name: str,
         description: str | None, schema_raw: Any, observed_at: str | None, **kw: Any) -> dict[str, Any]:
    schema, status = parse_schema(schema_raw) if not isinstance(schema_raw, tuple) else schema_raw
    rec = {"tool_record_id": f"{source_id}:{native_key}", "source_id": source_id, "source_revision": revision,
           "server_record_id": server_record_id, "observation_type": otype, "tool_name": name,
           "description": description, "input_schema": json.dumps(schema, ensure_ascii=False) if schema is not None else None,
           "schema_status": status, "observed_at": observed_at, "tdqs_grade": None, "has_output_schema": None,
           "annotations": None, "schema_parse_method": "json" if status == "present" else None}
    rec.update(kw)
    return rec


# ---------------------------------------------------------------------------------------------
def official_registry():
    from common.provenance import read_json
    from common.paths import MANIFESTS, ROOT
    m = read_json(MANIFESTS / "source_manifest.json")["sources"]["official_registry"]
    path = ROOT / m["files"][0]["local_path"]
    rev = m["revision"]
    servers, idents = [], []
    seen = set()
    with gzip.open(path, "rt") as f:
        for line in f:
            page = json.loads(line)
            for item in page["body"].get("servers", []):
                s = item.get("server", item)
                meta = (item.get("_meta") or {}).get("io.modelcontextprotocol.registry/official", {})
                name, version = s.get("name"), s.get("version")
                key = f"{name}@{version}"
                if key in seen:
                    continue
                seen.add(key)
                repo = norm_repo((s.get("repository") or {}).get("url"))
                pkgs = s.get("packages") or []
                remotes = s.get("remotes") or []
                pk = [norm_package(p.get("registryType") or p.get("registry_type") or p.get("registry_name"),
                                   p.get("identifier") or p.get("name")) for p in pkgs]
                eps = [r.get("url") for r in remotes if r.get("url")]
                rec = server("official_registry", rev, key, "registry_listing", name=s.get("title") or name,
                             registry_name=name, version=version, package_key=next((p for p in pk if p), None),
                             package_version=next((p.get("version") for p in pkgs if p.get("version")), None),
                             repository=repo, endpoint=norm_endpoint(eps[0]) if eps else None,
                             endpoint_host=endpoint_host(eps[0]) if eps else None,
                             transport=",".join(sorted(({(r.get("type") or "") for r in remotes} |
                                                        {((p.get("transport") or {}).get("type") or "") for p in pkgs}) - {""})) or None,
                             status=meta.get("status"), observed_at=meta.get("updatedAt") or meta.get("publishedAt"),
                             description=s.get("description"), is_latest=meta.get("isLatest"))
                servers.append(rec)
                sid = rec["server_record_id"]
                idents.append(ident(sid, "registry_name", name, version))
                for p in pk:
                    idents.append(ident(sid, "package", p, version))
                idents.append(ident(sid, "repository", repo))
                for e in eps:
                    idents.append(ident(sid, "endpoint", norm_endpoint(e), version))
    return servers, [i for i in idents if i], []


def automatelab():
    src = source("automatelab_bd2ded9d")
    rev = src["revision"]
    con = duckdb.connect()
    srows = con.sql(f"select * from read_parquet('{_one('automatelab_bd2ded9d/*/data/servers.parquet')}')").pl().to_dicts()
    servers, idents, by_pkg = [], [], {}
    for r in srows:
        info = {}
        try:
            info = json.loads(r["server_info"]) if r.get("server_info") else {}
        except Exception:
            info = {}
        pkg = norm_package("npm", r["package"])
        key = f"{r['name']}|{r['package']}"
        rec = server("automatelab_bd2ded9d", rev, key, "introspection_attempt", name=r["name"], package_key=pkg,
                     package_version=r.get("package_version") or None, status=r["status"],
                     tool_count=None if r.get("tool_count") is None else int(r["tool_count"]),
                     observed_at=r.get("observed_at") or "2026-10-12T14:07:09Z", transport="stdio",
                     description=None)
        rec["server_reported_name"], rec["server_reported_version"] = info.get("name"), info.get("version")
        servers.append(rec)
        idents.append(ident(rec["server_record_id"], "package", pkg, rec["package_version"]))
        by_pkg.setdefault(r["package"], []).append(rec["server_record_id"])
    trows = con.sql(f"select * from read_parquet('{_one('automatelab_bd2ded9d/*/data/tools.parquet')}')").pl().to_dicts()
    tools = []
    for i, r in enumerate(trows):
        sids = [s for s in by_pkg.get(r["package"], [])]
        ok = [s for s in sids if s.endswith(f"{r['server_name']}|{r['package']}")]
        sid = (ok or sids or [f"automatelab_bd2ded9d:{r['server_name']}|{r['package']}"])[0]
        tools.append(tool("automatelab_bd2ded9d", rev, sid, f"{r['package']}#{r['tool_name']}#{i}", "introspected",
                          r["tool_name"], r["tool_description"], r["input_schema"], "2026-10-12T14:07:09Z",
                          source_schema_validation=r.get("schema_validation_status")))
    return servers, [i for i in idents if i], tools


def _py_or_json(raw: Any) -> tuple[Any, str, str | None]:
    """Neuronto serializes input_schema as a Python literal; parse safely with ast.literal_eval."""
    if raw is None:
        return None, "missing", None
    if isinstance(raw, dict):
        return raw, "present", "native"
    s = str(raw)
    try:
        return json.loads(s), "present", "json"
    except Exception:
        pass
    try:
        v = ast.literal_eval(s)
        return v, "present", "python_literal"
    except Exception:
        return None, "invalid", None


def neuronto():
    src = source("neuronto_ard")
    rev = src["revision"]
    servers, idents, tools = [], [], []
    for line in open(_one("neuronto_ard/*/servers.jsonl")):
        r = json.loads(line)
        key = f"{r['identifier']}|{r['endpoint']}"
        rec = server("neuronto_ard", rev, key, "introspection_attempt", name=r.get("name"),
                     endpoint=norm_endpoint(r.get("endpoint")), endpoint_host=endpoint_host(r.get("endpoint")),
                     transport="streamable-http", status=r.get("introspection_status"),
                     requires_auth=r.get("requires_auth"), tool_count=r.get("verified_tool_count"),
                     observed_at=_ts(r.get("introspected_at")), _publisher=r.get("publisher"))
        rec["latency_ms"] = r.get("latency_ms")
        rec["listed_in"] = ",".join(r.get("listed_in") or [])
        rec["server_reported_name"] = r.get("server_reported_name")
        servers.append(rec)
        idents.append(ident(rec["server_record_id"], "endpoint", rec["endpoint"]))
        idents.append(ident(rec["server_record_id"], "air_identifier", r["identifier"]))
    for i, line in enumerate(open(_one("neuronto_ard/*/tools.jsonl"))):
        r = json.loads(line)
        sid = f"neuronto_ard:{r['server_identifier']}|{r['endpoint']}"
        if r.get("input_schema_truncated"):
            schema, status, method = None, "truncated", None
        else:
            schema, status, method = _py_or_json(r.get("input_schema"))
        t = tool("neuronto_ard", rev, sid, f"{r['server_identifier']}#{r['tool_name']}#{i}", "introspected",
                 r["tool_name"], r.get("tool_description"), (schema, status), _ts(r.get("verified_at")))
        t["schema_parse_method"] = method
        t["tool_title"] = r.get("tool_title")
        tools.append(t)
    return servers, [i for i in idents if i], tools


def mcp_research_alliance():
    src = source("mcp_research_alliance")
    rev = src["revision"]
    con = duckdb.connect()
    P = lambda t: _one(f"mcp_research_alliance/*/parquet/{t}.parquet")  # noqa: E731
    srows = con.sql(f"select server_id::varchar as server_id, repository_url, website_url, server_name, canonical_name, discovery_source, created_at::varchar created_at, last_updated::varchar last_updated from read_parquet('{P('mcp_servers')}')").pl().to_dicts()
    trans = con.sql(f"select server_id::varchar sid, transport_type, endpoint_url, package_registry, package_identifier from read_parquet('{P('mcp_server_transports')}')").pl().to_dicts()
    listings = con.sql(f"""select l.server_id::varchar sid, l.listed_as_name, r.registry_name registry
        from read_parquet('{P('server_registry_listings')}') l join read_parquet('{P('mcp_registries')}') r on l.registry_id = r.registry_id""").pl().to_dicts()
    by_sid: dict[str, dict] = {}
    for t in trans:
        d = by_sid.setdefault(t["sid"], {"pk": [], "ep": [], "tr": set()})
        if t["package_identifier"]:
            d["pk"].append(norm_package(t["package_registry"], t["package_identifier"]))
        if t["endpoint_url"]:
            d["ep"].append(t["endpoint_url"])
        if t["transport_type"]:
            d["tr"].add(t["transport_type"])
    official = {}
    for l in listings:
        if l["registry"] == "Official-Registry" and l["listed_as_name"]:
            official.setdefault(l["sid"], l["listed_as_name"])
    servers, idents = [], []
    for r in srows:
        sid_native = r["server_id"]
        d = by_sid.get(sid_native, {"pk": [], "ep": [], "tr": set()})
        repo = norm_repo(r["repository_url"])
        pk = next((p for p in d["pk"] if p), None)
        ep = d["ep"][0] if d["ep"] else None
        reg = official.get(sid_native)
        rec = server("mcp_research_alliance", rev, sid_native, "directory_listing", name=r["server_name"] or r["canonical_name"],
                     registry_name=reg if reg and "/" in reg else None, package_key=pk, repository=repo,
                     endpoint=norm_endpoint(ep), endpoint_host=endpoint_host(ep),
                     transport=",".join(sorted(d["tr"])) or None, observed_at=r["last_updated"],
                     description=None)
        rec["discovery_source"] = r["discovery_source"]
        servers.append(rec)
        s = rec["server_record_id"]
        idents.append(ident(s, "registry_name", rec["registry_name"]))
        for p in d["pk"]:
            idents.append(ident(s, "package", p))
        idents.append(ident(s, "repository", repo))
        for e in d["ep"]:
            idents.append(ident(s, "endpoint", norm_endpoint(e)))
    tools = []
    cur = con.execute(f"select tool_id::varchar tid, server_id::varchar sid, tool_name, original_description, input_json_schema, discovered_at::varchar disc, source, tdqs_grade, output_json_schema from read_parquet('{P('mcp_tools')}')")
    while True:
        batch = cur.fetchmany(50000)
        if not batch:
            break
        for tid, sid, name, desc, schema, disc, srcname, grade, outs in batch:
            otype = "introspected" if srcname == "probe" else "third_party_reported"
            t = tool("mcp_research_alliance", rev, f"mcp_research_alliance:{sid}", tid, otype, name, desc, schema, disc,
                     tdqs_grade=grade, has_output_schema=bool(outs))
            t["reported_by"] = "glama" if srcname == "glama" else "mra_probe"
            tools.append(t)
    return servers, [i for i in idents if i], tools


def cohere_ate():
    src = source("cohere_ate")
    rev = src["revision"]
    con = duckdb.connect()
    srows = con.sql(f"select mcp_id, name, description, github_url, source, scraped_at, npm_package, pypi_package, n_tools, category from read_parquet('{_one('cohere_ate/*/data/servers/*.parquet')}')").pl().to_dicts()
    servers, idents = [], []
    for r in srows:
        repo = norm_repo(r["github_url"])
        pk = norm_package("npm", r["npm_package"]) if r["npm_package"] else norm_package("pypi", r["pypi_package"]) if r["pypi_package"] else None
        rec = server("cohere_ate", rev, r["mcp_id"], "directory_listing", name=r["name"], package_key=pk, repository=repo,
                     tool_count=None if r["n_tools"] is None else int(r["n_tools"]), observed_at=r["scraped_at"],
                     description=r["description"])
        rec["listing_registry"], rec["ate_category"] = r["source"], r["category"]
        servers.append(rec)
        s = rec["server_record_id"]
        if r["npm_package"]:
            idents.append(ident(s, "package", norm_package("npm", r["npm_package"])))
        if r["pypi_package"]:
            idents.append(ident(s, "package", norm_package("pypi", r["pypi_package"])))
        idents.append(ident(s, "repository", repo))
    tools = []
    cur = con.execute(f"select tool_id, mcp_id, tool_name, description, in_analysis_set, cluster_id from read_parquet('{_one('cohere_ate/*/data/tools/*.parquet')}')")
    while True:
        batch = cur.fetchmany(100000)
        if not batch:
            break
        for tid, mcp, name, desc, ias, cl in batch:
            t = tool("cohere_ate", rev, f"cohere_ate:{mcp}", tid, "documentation_extracted", name, desc, None, None)
            t["schema_status"] = "not_collected_by_source"
            t["ate_in_analysis_set"], t["ate_cluster_id"] = ias, cl
            tools.append(t)
    return servers, [i for i in idents if i], tools


def histor():
    src = source("histor")
    rev = src["revision"]
    servers, idents = [], []
    with gzip.open(_one("histor/*/servers.jsonl.gz"), "rt") as f:
        for line in f:
            r = json.loads(line)
            ep = r.get("endpoint") or ""
            pk = None
            if ep.startswith("npm:"):
                pk = norm_package("npm", ep[4:])
            elif ep.startswith("pypi:"):
                pk = norm_package("pypi", ep[5:])
            repo = norm_repo(r.get("repository"))
            reg_name = r.get("name") if r.get("registry", "").endswith("registry.modelcontextprotocol.io") else None
            rec = server("histor", rev, r["id"], "history_index", name=r.get("title") or r.get("name"),
                         registry_name=reg_name, version=r.get("version"), package_key=pk,
                         package_version=r.get("packageVersion"), repository=repo,
                         endpoint=norm_endpoint(ep) if ep.startswith("http") else None,
                         endpoint_host=endpoint_host(ep) if ep.startswith("http") else None,
                         transport=r.get("transport"), status=r.get("lastStatus"), tool_count=r.get("toolCount"),
                         observed_at=_iso(r.get("lastObserved") or r.get("lastAttempt")),
                         description=r.get("description"), delisted=r.get("delisted"))
            rec["histor_changes"], rec["histor_observations"] = r.get("changes"), r.get("observations")
            rec["histor_toolset_digest"], rec["histor_first_pinned"] = r.get("toolSetDigest"), _iso(r.get("firstPinned"))
            rec["histor_block_matches"], rec["histor_advise_matches"] = r.get("blockMatches"), r.get("adviseMatches")
            servers.append(rec)
            s = rec["server_record_id"]
            idents.append(ident(s, "registry_name", reg_name, r.get("version")))
            idents.append(ident(s, "package", pk, r.get("packageVersion")))
            idents.append(ident(s, "repository", repo))
            idents.append(ident(s, "endpoint", rec["endpoint"]))
    return servers, [i for i in idents if i], []


LOADERS = {
    "official_registry": official_registry,
    "automatelab_bd2ded9d": automatelab,
    "neuronto_ard": neuronto,
    "mcp_research_alliance": mcp_research_alliance,
    "cohere_ate": cohere_ate,
    "histor": histor,
}


def histor_api():
    """Tool sets fetched by digest for the MCP-Atlas harness packages (see ingestion/histor_toolsets.py).
    One server record per digest (the versions that served it are listed), one tool record per tool."""
    obs_path = RAW / "histor_api" / "atlas_package_observations.json"
    obs = json.loads(obs_path.read_text())
    by_digest: dict[str, list[dict]] = {}
    for o in obs:
        by_digest.setdefault(o["digest"], []).append(o)
    servers, idents, tools = [], [], []
    for digest, rows in sorted(by_digest.items()):
        f = RAW / "histor_api" / "toolsets" / (digest.replace("/", "_").replace("+", "-") + ".json")
        body = json.loads(f.read_text())
        versions = sorted({r["observed_version"] for r in rows if r["observed_version"]})
        first_obs = min(r["first_observed"] for r in rows)
        rec = server("histor_api", "content-addressed", digest, "introspection_attempt", name=rows[0]["server_key"],
                     package_key=rows[0]["package_key"], package_version=",".join(versions) or None, status="ok",
                     tool_count=len(body), observed_at=max(r["last_observed"] for r in rows), transport="stdio")
        rec["atlas_server_key"], rec["pinned_version"] = rows[0]["server_key"], rows[0]["pinned_version"]
        rec["first_observed"], rec["histor_server_id"] = first_obs, rows[0]["histor_server_id"]
        servers.append(rec)
        for v in versions or [None]:
            idents.append(ident(rec["server_record_id"], "package", rec["package_key"], v))
        for t in body:
            tools.append(tool("histor_api", "content-addressed", rec["server_record_id"], f"{digest}#{t.get('name')}",
                              "introspected", t.get("name"), t.get("description"), t.get("inputSchema"),
                              rec["observed_at"], has_output_schema="outputSchema" in t))
    return servers, [i for i in idents if i], tools


LOADERS["histor_api"] = histor_api
