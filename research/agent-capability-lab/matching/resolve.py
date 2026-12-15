"""Server-level entity resolution (matching levels 1-4) and tool-level exact definition matching
(level 5). Levels 6-7 (name/schema similarity, semantic similarity) live in experiments E02/E06
because they produce candidate hypotheses, never merges.

Rules
* Merge (union) only on exact identity keys: registry name (L1), package (L2), repository (L3),
  endpoint (L4).
* A repository or endpoint key is AMBIGUOUS when the records carrying it name more than one
  distinct registry name or package (monorepos, multi-tenant gateways). Package keys are
  anchored on authoritative sources (registry, HISTOR, AutomateLab, benchmark harness); scraped
  package claims (ATE, MRA) attach only when their repository agrees, because forks copy
  package.json. Ambiguous keys and rejected claims are recorded but never merged.
* Similar descriptions never merge anything.

Classes: verified (L1/L2), high_confidence_candidate (unambiguous L3/L4), ambiguous, unmatched.
All automated decisions carry review_status = "automated_unreviewed".
"""
from __future__ import annotations

import hashlib

import polars as pl

from common.paths import NORMALIZED

LEVEL = {"registry_name": 1, "package": 2, "repository": 3, "endpoint": 4}
CLASS_OF = {1: "verified", 2: "verified", 3: "high_confidence_candidate", 4: "high_confidence_candidate"}
PROVIDER_PRIORITY = ["registry_namespace", "repository_owner", "registry_github_namespace", "npm_scope",
                     "publisher_field", "endpoint_domain", "unknown"]


DERIVED = ["server_project_id", "match_level", "match_key_type", "match_key_value", "match_class",
           "n_ambiguous_keys", "project_sources", "project_records", "project_provider_id",
           "project_provider_method"]


# Sources that observe the package itself (registry metadata, package runs, the benchmark harness).
# ATE and MRA package fields are scraped from repository metadata and are copied by forks.
AUTHORITATIVE_PACKAGE_SOURCES = {"official_registry", "histor", "histor_api", "automatelab_bd2ded9d", "mcp_atlas"}


def package_members(recs, src_of, rec_repos, rec_names):
    """Which records a package key may merge, which are rejected, whether the key is ambiguous,
    and whether any membership rests on the weaker rule (then the link is a candidate, not verified).

    Authoritative records merge unless they name more than one registry name. Scraped records
    attach when their repository agrees with an authoritative repository (verified). When the
    authoritative records carry no repository at all (e.g. AutomateLab installs by package name),
    scraped records attach only if they all agree on at most one repository and one registry name
    that does not contradict the authoritative one (candidate). With no authoritative record,
    scraped records merge when they agree on one repository and name."""
    auth = [r for r in recs if src_of[r] in AUTHORITATIVE_PACKAGE_SOURCES]
    der = [r for r in recs if src_of[r] not in AUTHORITATIVE_PACKAGE_SOURCES]
    if auth:
        names = set().union(*(rec_names.get(r, set()) for r in auth))
        if len(names) > 1:
            return recs, [], True, False
        repos = set().union(*(rec_repos.get(r, set()) for r in auth))
        if not repos and der:
            d_repos = set().union(*(rec_repos.get(r, set()) for r in der))
            d_names = set().union(*(rec_names.get(r, set()) for r in der))
            if len(d_repos) <= 1 and len(d_names) <= 1 and (not names or not d_names or d_names == names):
                return list(auth) + list(der), [], False, True
        keep, rejected = list(auth), []
        for d in der:
            if repos and rec_repos.get(d, set()) & repos:
                keep.append(d)
            else:
                rejected.append(d)
        return keep, rejected, False, False
    repos = set().union(*(rec_repos.get(r, set()) for r in der))
    names = set().union(*(rec_names.get(r, set()) for r in der))
    if len(repos) <= 1 and len(names) <= 1:
        return der, [], False, False
    return der, [], True, False


class DSU:
    def __init__(self, n: int):
        self.p = list(range(n))

    def find(self, x: int) -> int:
        p = self.p
        while p[x] != x:
            p[x] = p[p[x]]
            x = p[x]
        return x

    def union(self, a: int, b: int) -> None:
        ra, rb = self.find(a), self.find(b)
        if ra != rb:
            self.p[max(ra, rb)] = min(ra, rb)


def resolve() -> dict[str, int]:
    # Start from the combined (un-resolved) columns only, so re-running is idempotent.
    servers = pl.read_parquet(NORMALIZED / "servers.parquet")
    servers = servers.drop([c for c in servers.columns if c in DERIVED or c.endswith("_right")])
    ids = pl.read_parquet(NORMALIZED / "server_identifiers.parquet").filter(pl.col("key_type").is_in(list(LEVEL)))
    ids = ids.with_columns(pl.when(pl.col("key_type") == "registry_name").then(pl.col("key_value").str.to_lowercase())
                           .otherwise(pl.col("key_value")).alias("key_value"))
    idx = {sid: i for i, sid in enumerate(servers["server_record_id"].to_list())}
    ids = ids.filter(pl.col("server_record_id").is_in(list(idx)))
    src_of = dict(zip(servers["server_record_id"].to_list(), servers["source_id"].to_list()))

    # Anchor identities per record: registry names and packages it carries.
    anchors = ids.filter(pl.col("key_type").is_in(["registry_name", "package", "repository"])).group_by("server_record_id").agg(
        pl.col("key_value").filter(pl.col("key_type") == "registry_name").unique().alias("names"),
        pl.col("key_value").filter(pl.col("key_type") == "package").unique().alias("pkgs"),
        pl.col("key_value").filter(pl.col("key_type") == "repository").unique().alias("repos"))
    groups = ids.select("key_type", "key_value", "server_record_id").unique().join(anchors, on="server_record_id", how="left")
    key_stats = groups.group_by("key_type", "key_value").agg(
        pl.col("server_record_id").alias("records"),
        pl.col("server_record_id").n_unique().alias("n_records"),
        pl.col("names").list.explode(keep_nulls=False, empty_as_null=False).drop_nulls().unique().alias("distinct_names"),
        pl.col("pkgs").list.explode(keep_nulls=False, empty_as_null=False).drop_nulls().unique().alias("distinct_pkgs"),
        pl.col("repos").list.explode(keep_nulls=False, empty_as_null=False).drop_nulls().unique().alias("distinct_repos"))
    # Repository/endpoint keys shared by several registry names or packages (monorepos, multi-tenant
    # gateways) and package keys spread over several repositories or registry names (forks copying
    # package.json, scraped metadata) are ambiguous: recorded, never merged.
    key_stats = key_stats.with_columns(
        (pl.col("key_type").is_in(["repository", "endpoint"]) &
         ((pl.col("distinct_names").list.len() > 1) | (pl.col("distinct_pkgs").list.len() > 1))).alias("ambiguous"))
    rec_repos = {r: set(v or []) for r, v in anchors.select("server_record_id", "repos").iter_rows()}
    rec_names = {r: set(v or []) for r, v in anchors.select("server_record_id", "names").iter_rows()}
    pkg_ambiguous: list[dict] = []

    dsu = DSU(len(idx))
    best_level: dict[int, tuple[int, str, str]] = {}
    ambiguous_hits: dict[int, list[str]] = {}
    weak_keys: set[tuple[str, str]] = set()
    for kt, kv, recs, amb in key_stats.filter(pl.col("n_records") > 1).select(
            "key_type", "key_value", "records", "ambiguous").iter_rows():
        lv = LEVEL[kt]
        if kt == "package":
            recs, rejected, amb, weak = package_members(recs, src_of, rec_repos, rec_names)
            if weak:
                weak_keys.add((kt, kv))
            for r in rejected:
                ambiguous_hits.setdefault(idx[r], []).append(f"{kt}:{kv}")
            if amb or rejected:
                pkg_ambiguous.append({"key_type": kt, "key_value": kv, "n_records": len(recs) + len(rejected),
                                      "n_rejected": len(rejected), "fully_ambiguous": amb})
            if len(recs) < 2:
                continue
        nodes = [idx[r] for r in recs]
        if amb:
            for n in nodes:
                ambiguous_hits.setdefault(n, []).append(f"{kt}:{kv}")
            continue
        multi_source = len({src_of[r] for r in recs}) > 1
        for n in nodes[1:]:
            dsu.union(nodes[0], n)
        if multi_source:
            for n, r in zip(nodes, recs):
                cur = best_level.get(n)
                if cur is None or lv < cur[0]:
                    best_level[n] = (lv, kt, kv)

    roots = [dsu.find(i) for i in range(len(idx))]
    sids = servers["server_record_id"].to_list()
    root_key = {}
    for i, r in enumerate(roots):
        root_key.setdefault(r, sids[r])
    project_id = ["sp_" + hashlib.sha256(root_key[r].encode()).hexdigest()[:16] for r in roots]
    servers = servers.with_columns(pl.Series("server_project_id", project_id))

    # Per-record match classification.
    lv_col, kt_col, kv_col, cls_col, amb_col = [], [], [], [], []
    for i in range(len(idx)):
        b = best_level.get(i)
        amb = ambiguous_hits.get(i)
        if b:
            lv_col.append(b[0]); kt_col.append(b[1]); kv_col.append(b[2])
            cls_col.append("high_confidence_candidate" if (b[1], b[2]) in weak_keys else CLASS_OF[b[0]])
        elif amb:
            lv_col.append(None); kt_col.append(amb[0].split(":", 1)[0]); kv_col.append(amb[0].split(":", 1)[1]); cls_col.append("ambiguous")
        else:
            lv_col.append(None); kt_col.append(None); kv_col.append(None); cls_col.append("unmatched")
        amb_col.append(len(amb) if amb else 0)
    servers = servers.with_columns(pl.Series("match_level", lv_col, dtype=pl.Int8), pl.Series("match_key_type", kt_col),
                                   pl.Series("match_key_value", kv_col), pl.Series("match_class", cls_col),
                                   pl.Series("n_ambiguous_keys", amb_col))

    # Cross-source matches: each record x each OTHER source present in its project.
    proj_sources = servers.group_by("server_project_id").agg(pl.col("source_id").unique().alias("project_sources"),
                                                              pl.len().alias("project_records"))
    servers = servers.join(proj_sources, on="server_project_id", how="left")
    xs = servers.filter(pl.col("project_sources").list.len() > 1).select(
        "server_record_id", "source_id", "server_project_id", "match_level", "match_key_type", "match_key_value",
        "match_class", "project_sources").explode("project_sources").filter(pl.col("project_sources") != pl.col("source_id"))
    xs = xs.rename({"project_sources": "matched_source_id"}).with_columns(
        pl.lit("exact_identity_key_union").alias("matching_method"),
        pl.when(pl.col("match_level").is_in([1, 2])).then(1.0).when(pl.col("match_level").is_in([3, 4])).then(0.9)
          .otherwise(0.8).alias("matching_score"),
        (pl.col("match_key_type").fill_null("transitive") + pl.lit("=") + pl.col("match_key_value").fill_null("via project")).alias("evidence"),
        pl.when(pl.col("match_class") == "unmatched").then(pl.lit("transitive_candidate")).otherwise(pl.col("match_class")).alias("confidence_level"),
        pl.lit("automated_unreviewed").alias("review_status"), pl.lit("server").alias("entity_level"))
    amb = key_stats.filter(pl.col("ambiguous")).select("key_type", "key_value", "n_records",
                                                       pl.col("distinct_names").list.len().alias("n_names"),
                                                       pl.col("distinct_pkgs").list.len().alias("n_pkgs"),
                                                       pl.col("distinct_repos").list.len().alias("n_repos"))
    if pkg_ambiguous:
        amb = pl.concat([amb, pl.DataFrame(pkg_ambiguous)], how="diagonal_relaxed")
    amb.write_parquet(NORMALIZED / "ambiguous_identity_keys.parquet")

    # Level 5: exact definition fingerprint shared across sources / projects.
    tools = pl.read_parquet(NORMALIZED / "tools.parquet", columns=["tool_record_id", "source_id", "server_record_id",
                                                                   "tool_name", "definition_fp", "observation_type"])
    tools = tools.join(servers.select("server_record_id", "server_project_id"), on="server_record_id", how="left")
    fp = tools.filter(pl.col("definition_fp").is_not_null()).group_by("definition_fp").agg(
        pl.col("source_id").n_unique().alias("n_sources"), pl.col("server_project_id").n_unique().alias("n_projects"),
        pl.len().alias("n_records"))
    tools = tools.join(fp, on="definition_fp", how="left")
    l5 = tools.filter(pl.col("n_sources") > 1).select(
        pl.col("tool_record_id").alias("server_record_id"), "source_id", "server_project_id",
        pl.lit(5, pl.Int8).alias("match_level"), pl.lit("definition_fp").alias("match_key_type"),
        pl.col("definition_fp").alias("match_key_value"),
        pl.when(pl.col("n_projects") == 1).then(pl.lit("verified")).otherwise(pl.lit("identical_definition_other_project")).alias("match_class"),
        pl.lit("*").alias("matched_source_id"), pl.lit("exact_definition_fingerprint").alias("matching_method"),
        pl.lit(1.0).alias("matching_score"), (pl.lit("definition_fp=") + pl.col("definition_fp")).alias("evidence"),
        pl.when(pl.col("n_projects") == 1).then(pl.lit("verified")).otherwise(pl.lit("ambiguous")).alias("confidence_level"),
        pl.lit("automated_unreviewed").alias("review_status"), pl.lit("tool").alias("entity_level"))
    cross = pl.concat([xs, l5], how="diagonal_relaxed")
    cross.write_parquet(NORMALIZED / "cross_source_matches.parquet")

    # Providers.
    servers = servers.with_columns(pl.col("provider_method").replace_strict(
        {m: i for i, m in enumerate(PROVIDER_PRIORITY)}, default=len(PROVIDER_PRIORITY)).alias("_prio"))
    proj_provider = servers.filter(pl.col("provider_id").is_not_null()).sort("_prio").group_by("server_project_id").agg(
        pl.col("provider_id").first().alias("project_provider_id"), pl.col("provider_method").first().alias("project_provider_method"))
    servers = servers.join(proj_provider, on="server_project_id", how="left").drop("_prio")
    servers.write_parquet(NORMALIZED / "servers.parquet")
    providers = servers.group_by("project_provider_id").agg(
        pl.col("server_project_id").n_unique().alias("n_server_projects"), pl.len().alias("n_server_records"),
        pl.col("source_id").unique().sort().alias("sources"), pl.col("project_provider_method").first().alias("identity_method")
    ).rename({"project_provider_id": "provider_id"}).filter(pl.col("provider_id").is_not_null())
    providers.write_parquet(NORMALIZED / "providers.parquet")
    projects = servers.group_by("server_project_id").agg(
        pl.len().alias("n_records"), pl.col("source_id").unique().sort().alias("sources"),
        pl.col("registry_name").drop_nulls().first().alias("registry_name"),
        pl.col("package_key").drop_nulls().first().alias("package_key"),
        pl.col("repository").drop_nulls().first().alias("repository"),
        pl.col("project_provider_id").first().alias("provider_id"),
        pl.col("endpoint").drop_nulls().n_unique().alias("n_endpoints"),
        pl.col("version").drop_nulls().n_unique().alias("n_registry_versions"))
    projects.write_parquet(NORMALIZED / "server_projects.parquet")

    # Tool identities and definition versions (identity = project + tool name).
    t = pl.read_parquet(NORMALIZED / "tools.parquet", columns=["tool_record_id", "source_id", "server_record_id", "tool_name",
                                                              "definition_fp", "observed_at", "observation_type"])
    t = t.join(servers.select("server_record_id", "server_project_id"), on="server_record_id", how="left")
    tv = t.filter(pl.col("definition_fp").is_not_null()).group_by("server_project_id", "tool_name", "definition_fp").agg(
        pl.len().alias("n_observations"), pl.col("source_id").unique().sort().alias("sources"),
        pl.col("observed_at").min().alias("first_observed"), pl.col("observed_at").max().alias("last_observed"))
    tv = tv.with_columns(pl.len().over("server_project_id", "tool_name").alias("n_definition_versions"),
                         ("tid_" + (pl.col("server_project_id") + "|" + pl.col("tool_name")).hash().cast(pl.Utf8)).alias("tool_identity_id"))
    tv.write_parquet(NORMALIZED / "tool_versions.parquet")
    t.select("tool_record_id", "server_project_id").write_parquet(NORMALIZED / "tool_record_projects.parquet")
    return {"server_records": servers.height, "server_projects": projects.height, "providers": providers.height,
            "cross_source_rows": cross.height, "ambiguous_keys": amb.height, "tool_definition_versions": tv.height}
