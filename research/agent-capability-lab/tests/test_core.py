"""Unit tests on small hand-constructed fixtures whose correct outputs are known."""
import math
import sys
from pathlib import Path

import numpy as np
import polars as pl
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from experiments.common import entropy, gini, holm, mcnemar, paired_bootstrap, wilson  # noqa: E402
from experiments.e07_retrieval import metrics, rank_of, topk  # noqa: E402
from experiments.atlas_demand import _pair_stats  # noqa: E402
from experiments.e02_redundancy import jacc, norm_name, toks  # noqa: E402
from experiments.e08_e10 import compress, verify_contract  # noqa: E402
from matching.resolve import package_members  # noqa: E402
from normalization.build import unique_tool_ids  # noqa: E402
from retrieval.methods import BM25, tokenize  # noqa: E402


def test_gini_and_entropy():
    assert gini([5, 5, 5, 5]) == pytest.approx(0.0)
    assert gini([0, 0, 0, 10]) == pytest.approx(0.75)
    h, hn = entropy([1, 1, 1, 1])
    assert h == pytest.approx(2.0) and hn == pytest.approx(1.0)


def test_wilson_and_holm_and_mcnemar():
    lo, hi = wilson(50, 100)
    assert lo == pytest.approx(0.4038, abs=1e-3) and hi == pytest.approx(0.5962, abs=1e-3)
    adj = holm({"a": 0.01, "b": 0.04, "c": 0.03})
    assert adj == {"a": 0.03, "c": 0.06, "b": 0.06}
    m = mcnemar([1, 1, 1, 0], [0, 0, 0, 0])
    assert m["a_only"] == 3 and m["b_only"] == 0 and m["p_exact"] == pytest.approx(0.25)


def test_paired_bootstrap_zero_difference():
    r = paired_bootstrap([0.5] * 20, [0.5] * 20, n_boot=500)
    assert r["diff"] == 0 and r["ci95"] == [0.0, 0.0]


def test_rank_tie_break_and_topk():
    s = np.array([0.5, 0.9, 0.5, 0.1])
    assert rank_of(s, 1) == 1 and rank_of(s, 0) == 2 and rank_of(s, 2) == 3
    assert topk(s, 3).tolist() == [1, 0, 2]


def test_retrieval_metrics_fixture():
    # docs 0..9, relevant groups {2} and {7}; scores rank doc 2 first and doc 7 sixth
    s = np.array([0.0, 0.5, 1.0, 0.4, 0.3, 0.2, 0.15, 0.1, 0.05, 0.01]) + 0.0
    s[7] = 0.25  # order: 2,1,3,4,7,5,6,8,9,0
    rows = {r["k"]: r for r in metrics(s, [{2}, {7}], 0, np.ones(10), 10)}
    assert rows[1]["recall"] == 0.5 and rows[1]["hit"] == 1.0 and rows[1]["first_step_hit"] == 1.0
    assert rows[5]["recall"] == 1.0 and rows[5]["complete_coverage"] == 1.0 and rows[5]["precision"] == pytest.approx(0.4)
    assert rows[3]["ndcg"] == pytest.approx(1 / (1 + 1 / math.log2(3)))
    assert rows[1]["mrr"] == 1.0 and rows[1]["mean_reference_rank"] == pytest.approx(3.0)
    assert rows[5]["tokens"] == 5.0
    assert 20 not in rows  # K beyond the 10 candidates is truncated


def test_bm25_hand_computed():
    b = BM25(["web search engine", "file disk read", "web page fetch"])  # note: sklearn stopwords include "system"
    # query "web": df=2, N=3 -> idf = ln(1 + (3-2+0.5)/(2+0.5)) = ln(1.6)
    s = b.scores("web", k1=1.2, b=0.75)
    idf = math.log(1.6)
    dl0, avg = 3, 3.0
    exp0 = idf * 1 * 2.2 / (1 + 1.2 * (1 - 0.75 + 0.75 * dl0 / avg))
    assert s[0] == pytest.approx(exp0, rel=1e-5) and s[1] == 0.0
    assert tokenize("The Web-Search of_a URL") == ["web", "search", "url"]


def test_pair_stats_lift():
    sets = [{"a", "b"}, {"a", "b"}, {"a"}, {"c"}]
    df = _pair_stats(sets, 2, 4).to_dicts()[0]
    assert df["tasks_both"] == 2 and df["confidence_a_to_b"] == pytest.approx(2 / 3)
    assert df["lift"] == pytest.approx((2 / 4) / ((3 / 4) * (2 / 4)))


def test_similarity_helpers():
    assert norm_name("getUserProfile") == "get_user_profile"
    assert jacc(toks("search the web"), toks("web search")) == 1.0
    assert jacc(frozenset(), frozenset()) is None


def test_compression_preserves_contract():
    d = {"name": "t", "description": "Search the web. Returns links.", "input_schema": {"type": "object", "required": ["q"],
         "properties": {"q": {"type": "string", "description": "Query text. Long explanation here."}, "n": {"type": "integer", "enum": [1, 2]}}}}
    c = compress(d)
    assert c["description"] == "Search the web." and verify_contract(d, c)
    bad = {**c, "input_schema": {**c["input_schema"], "required": []}}
    assert not verify_contract(d, bad)


def test_unique_tool_ids():
    df = pl.DataFrame({"tool_record_id": ["x", "x", "y", "x"]})
    assert unique_tool_ids(df)["tool_record_id"].to_list() == ["x", "x#dup1", "y", "x#dup2"]


def test_package_members_rules():
    src = {"a1": "automatelab_bd2ded9d", "m1": "mcp_research_alliance", "m2": "mcp_research_alliance"}
    # authoritative record without repository; scraped records agree on one repo -> candidate merge
    keep, rej, amb, weak = package_members(["a1", "m1", "m2"], src, {"m1": {"r"}, "m2": {"r"}}, {})
    assert set(keep) == {"a1", "m1", "m2"} and weak and not amb
    # scraped records disagree on repositories -> rejected, authoritative kept
    keep, rej, amb, weak = package_members(["a1", "m1", "m2"], src, {"m1": {"r"}, "m2": {"s"}}, {})
    assert keep == ["a1"] and set(rej) == {"m1", "m2"} and not weak


def test_package_excludes_restricted_and_secret_paths():
    from evaluation.package import NEVER, RESULTS_EXCLUDE, _match
    for rel in ["data/raw/cohere_ate/x.parquet", "data/normalized/tools.parquet", "data/cache/embeddings/catalog_000.npy",
                ".env", "configs/.env.local", "model.onnx", "a/b/api_secret.txt"]:
        assert _match(rel, NEVER + RESULTS_EXCLUDE), rel
    # inference plans ship: their definitions are CC BY 4.0 only, enforced by e08_e10.write_attribution
    for rel in ["results/e07_retrieval/retrieval_summary.csv", "reports/dashboard.html", "run.py", ".env.example",
                "results/e08_e10_inference/plans/e08.jsonl", "results/e08_e10_inference/plans/ATTRIBUTION.md"]:
        assert not _match(rel, NEVER + RESULTS_EXCLUDE), rel


def test_dashboard_template_has_data_slot_and_no_remote_assets():
    from pathlib import Path
    t = (Path(__file__).resolve().parents[1] / "visualization" / "dashboard_template.html").read_text()
    assert t.count("/*__DATA__*/null") == 1
    assert "http://" not in t.replace("http://www.w3.org/2000/svg", "") and "<script src" not in t and "<link " not in t


def test_redistribution_withholds_only_text_with_no_open_source():
    import polars as pl
    from validation.redistribution import withheld_fingerprints
    t = pl.LazyFrame({
        "tool_record_id": ["r1", "r2", "r3", "r4", "r5", "r6"],
        "source_id": ["mcp_research_alliance", "mcp_research_alliance", "neuronto_ard", "cohere_ate", "mcp_research_alliance", "glama"],
        "observation_type": ["third_party_reported", "third_party_reported", "introspected", "documentation_extracted", "introspected", "third_party_reported"],
        "name_desc_fp": ["only_glama_via_mra", "also_open", "also_open", "only_ate", "mra_introspected", None],
    })
    w = withheld_fingerprints(t, not_allowed={"cohere_ate", "glama"})
    assert w == {"only_glama_via_mra", "only_ate"}


# ---------------------------------------------------------------- E08-E10 (no network; test doubles only)
def _plans_or_skip():
    import pytest
    from experiments.e08_e10 import PLANS
    if not (PLANS / "inventory.json").exists():
        pytest.skip("inference plans not built")
    from experiments.e08_e10 import load_plans
    return load_plans()


def test_e08_plans_have_exact_tool_counts_and_no_reference_distractors():
    inv, items = _plans_or_skip()
    for it in items:
        shortlist = it["exp"] == "e10" and it["condition"].startswith(("bm25", "capability", "dynamic"))
        assert it["tools"].count(it["target"]) == (it["tools"].count(it["target"]) if shortlist else 1), it["condition"]
        assert it["tools"].count(it["target"]) <= 1
        assert len(set(it["tools"])) == len(it["tools"])
        if it["exp"] == "e08":
            n = int(it["condition"].split("_")[0][1:])
            assert len(it["tools"]) == n
            others = set(it["tools"]) - {it["target"]}
            assert not (others & set(it["reference_tools"]))
        if it["exp"] == "e09":
            assert len(it["tools"]) == 10
    conds = {(it["exp"], it["condition"]) for it in items}
    assert len([c for c in conds if c[0] == "e09"]) == 8 and len([c for c in conds if c[0] == "e10"]) == 8


def test_materialize_neutral_names_cache_and_meta_tool():
    from experiments.e08_e10 import META_TOOL, materialize
    inv, items = _plans_or_skip()
    e09 = next(i for i in items if i["exp"] == "e09" and "name=neutral" in i["condition"])
    api, nm = materialize(e09, inv)
    shown = [t["name"] for t in api]
    assert e09["target"] not in shown and nm[[k for k, v in nm.items() if v == e09["target"]][0]] == e09["target"]
    full = next(i for i in items if i["condition"] == "full_inventory")
    api, _ = materialize(full, inv)
    assert len(api) == 220 and api[-1].get("cache_control") == {"type": "ephemeral"} and "cache_control" not in api[0]
    dyn = next(i for i in items if i["condition"] == "dynamic_k5")
    api, _ = materialize(dyn, inv)
    assert api[-1]["name"] == META_TOOL["name"] and len(api) == 6


class _Block:
    def __init__(self, **kw):
        self.__dict__.update(kw)


class _Usage:
    def __init__(self, i, o):
        self.input_tokens, self.output_tokens, self.cache_read_input_tokens, self.cache_creation_input_tokens = i, o, 0, 0


class _Resp:
    def __init__(self, blocks, stop="tool_use"):
        self.content, self.stop_reason, self.usage, self.stop_details, self.id = blocks, stop, _Usage(100, 20), None, "msg_test"

    def model_dump(self, mode="json"):
        return {"test_double": True}


class _FakeMessages:
    def __init__(self, script):
        self.script, self.calls = list(script), []

    def create(self, **kw):
        self.calls.append(kw)
        return self.script.pop(0)


def test_dynamic_protocol_expands_once_and_records_both_turns():
    from providers.adapters import AnthropicAdapter, InferenceRecord
    fake = type("C", (), {})()
    fake.messages = _FakeMessages([
        _Resp([_Block(type="tool_use", id="tu1", name="find_more_tools", input={"query": "weather"})]),
        _Resp([_Block(type="tool_use", id="tu2", name="get_weather", input={"city": "Oslo"})])])
    ad = AnthropicAdapter("claude-haiku-5-5", client=fake)
    tools = [{"name": "a", "description": "", "input_schema": {"type": "object"}},
             {"name": "find_more_tools", "description": "", "input_schema": {"type": "object"}}]
    rec = InferenceRecord("anthropic", "claude-haiku-5-5", {}, "t", "e10", "dynamic_k5", ["a", "find_more_tools"], 0, record_type="fixture")
    added = ([{"name": "get_weather", "description": "", "input_schema": {"type": "object"}}], {"get_weather": "get_weather"})
    rec = ad.call_dynamic(rec, "prompt", tools, lambda q: added)
    assert rec.selected_tools == ["get_weather"] and rec.meta["expanded"] and rec.meta["query"] == "weather"
    assert len(rec.turns) == 2 and rec.input_tokens == 200 and rec.output_tokens == 40
    second = fake.messages.calls[1]
    assert [m["role"] for m in second["messages"]] == ["user", "assistant", "user"]
    assert second["messages"][2]["content"][0]["tool_use_id"] == "tu1"
    assert "temperature" not in second and second["tool_choice"] == {"type": "auto"}


def test_refusal_is_recorded_without_a_selection():
    from providers.adapters import AnthropicAdapter, InferenceRecord
    fake = type("C", (), {})()
    fake.messages = _FakeMessages([_Resp([_Block(type="tool_use", id="x", name="a", input={})], stop="refusal")])
    rec = AnthropicAdapter("claude-haiku-5-5", client=fake).call(
        InferenceRecord("anthropic", "m", {}, "t", "e08", "c", ["a"], 0, record_type="fixture"), "p", [{"name": "a", "input_schema": {}}])
    assert rec.stop_reason == "refusal" and rec.selected_tools == []


def test_runner_refuses_without_budget_and_sends_nothing(tmp_path, monkeypatch):
    import pytest
    import experiments.e08_e10 as m
    _plans_or_skip()
    monkeypatch.setattr(m, "OBS", tmp_path)
    with pytest.raises(PermissionError):
        m.run_inference("claude-haiku-5-5", 0)
    with pytest.raises(PermissionError):
        m.run_inference("claude-haiku-5-5", 0.0001)  # calibration batch alone exceeds this
    assert not list(tmp_path.glob("*.jsonl")) or all(p.stat().st_size == 0 for p in tmp_path.glob("*.jsonl"))


def test_long_prompt_rate_applies_per_request_turn():
    import experiments.e08_e10 as m
    short = {"input_tokens": 1_000, "cache_read_tokens": 0, "cache_write_tokens": 0, "output_tokens": 100}
    # 101,600 prompt tokens, mostly cache reads: billed at Haiku 5.5's long-prompt rate ($0.50 / $2.50 per M).
    long = {"input_tokens": 300, "cache_read_tokens": 101_300, "cache_write_tokens": 0, "output_tokens": 200}
    assert m.record_cost({"turns": [short]}, "claude-haiku-5-5") == pytest.approx((1_000 * 0.10 + 100 * 0.50) / 1e6)
    assert m.record_cost({"turns": [long]}, "claude-haiku-5-5") == pytest.approx(
        (300 * 0.50 + 101_300 * 0.50 * 0.10 + 200 * 2.50) / 1e6)
    # Each turn is priced on its own prompt size, not the record's total.
    assert m.record_cost({"turns": [short, short]}, "claude-haiku-5-5") == pytest.approx(2 * (1_000 * 0.10 + 100 * 0.50) / 1e6)
    # A record without turns is priced as one request; models without a long-prompt rate keep their flat price.
    assert m.record_cost(long, "claude-opus-5-5") == pytest.approx((300 * 4 + 101_300 * 4 * 0.10 + 200 * 20) / 1e6)
    assert m.prices("claude-haiku-5-5", 100_000) == (0.10, 0.50) and m.prices("claude-haiku-5-5", 100_001) == (0.50, 2.50)


def test_evaluate_scores_selection_against_the_target():
    from experiments.e08_e10 import evaluate
    inv, items = _plans_or_skip()
    it = next(i for i in items if i["exp"] == "e08")
    ok = evaluate({"selected_tools": [it["target"]], "arguments": [{}], "name_map": {}}, it, inv)
    assert ok["selection_correct"] and ok["target_exposed"] and not ok["invalid_tool"]
    wrong = next(t for t in it["tools"] if t != it["target"])
    bad = evaluate({"selected_tools": [wrong], "arguments": [{}], "name_map": {}}, it, inv)
    assert not bad["selection_correct"]
    none = evaluate({"selected_tools": [], "arguments": [], "name_map": {}}, it, inv)
    assert none["no_tool_call"] and not none["selection_correct"]
    inval = evaluate({"selected_tools": ["not_a_tool"], "arguments": [{}], "name_map": {}}, it, inv)
    assert inval["invalid_tool"]


def test_plan_attribution_refuses_restricted_definition_sources(tmp_path, monkeypatch):
    from experiments import e08_e10
    monkeypatch.setattr(e08_e10, "PLANS", tmp_path)
    monkeypatch.setattr(e08_e10, "NORMALIZED", tmp_path)  # no tools.parquet: the stream check is skipped
    ok = [{"tool_name": "a", "definition_source": "histor_api", "definition_tool_record_id": "histor_api:x"},
          {"tool_name": "b", "definition_source": None, "definition_tool_record_id": None}]
    assert e08_e10.write_attribution(ok) == {"histor_api": 1}
    assert "CC BY 4.0" in (tmp_path / "ATTRIBUTION.md").read_text()
    import pytest
    with pytest.raises(RuntimeError):
        e08_e10.write_attribution(ok + [{"tool_name": "c", "definition_source": "glama", "definition_tool_record_id": "glama:y"}])


def test_e12_exposure_cost_reconciles():
    """E12's committed results: costs are tokens x list price, ratios and turns agree, recall stays in its interval."""
    import json

    from experiments.e12_exposure_cost import INPUT_PRICE

    root = Path(__file__).resolve().parents[1] / "results" / "e12_cost_overlap"
    if not (root / "summary.json").exists():
        pytest.skip("E12 not run")
    s = json.loads((root / "summary.json").read_text())
    rows = {r["strategy"]: r for r in s["exposure"]["strategies"]}
    assert set(rows) == {"all_220", "top_20", "top_10", "top_5", "task_enabled"}
    base = rows["task_enabled"]["per_task_mean"]
    for r in rows.values():
        for m, p in INPUT_PRICE.items():
            assert r[f"usd_per_1000_tasks_{m}"] == pytest.approx(r["per_task_mean"] * p / 1000)
        assert r["ratio_to_task_enabled"] == pytest.approx(r["per_task_mean"] / base)
        assert r["recall_lo"] <= r["recall"] <= r["recall_hi"] and r["complete"] <= r["recall"]
        assert r["per_task_mean_lo"] <= r["per_task_mean"] <= r["per_task_mean_hi"]
    tasks = pl.read_csv(root / "exposure_cost_tasks.csv")
    assert (tasks["per_task"] == tasks["per_request"] * tasks["turns"]).all()
    assert tasks.group_by("strategy").len()["len"].to_list() == [s["exposure"]["tasks"]] * 5
    assert rows["all_220"]["per_request_median"] == s["exposure"]["inventory_tokens"]


def test_selection_export_reconciles(tmp_path):
    import json
    from visualization import web_export
    base = web_export.RESULTS / "e08_e10_inference"
    if not (base / "inference_summary.json").exists() or not (base / "run_manifest.json").exists():
        pytest.skip("E08-E10 not run")
    out = web_export.build_selection(tmp_path, "https://example.org/repo")
    d = json.loads(open(out["json"]).read())
    run = d["run"]
    assert run["successful"] + run["errors"] == run["requests"] == sum(run["stopReasons"].values())
    assert run["spentUsd"] >= run["spentUsdStandardRateOnly"] > 0
    for exp in ("e08", "e09", "e10"):
        for c in d[exp]["conditions"]:
            for m in ("correct", "anyReference", "sameCapability", "exactArguments"):
                assert c[m]["low"] <= c[m]["value"] <= c[m]["high"]
            assert c["correctWhenShown"] <= c["targetShownTasks"] <= c["tasks"] == c["requests"]
            assert round(c["correctWhenShown"] / c["tasks"], 6) == c["correct"]["value"]  # a correct pick needs the target shown
    assert sum(c["requests"] for exp in ("e08", "e09", "e10") for c in d[exp]["conditions"]) == run["requests"]
    text = open(out["json"]).read() + open(out["csv"]).read()
    assert "sk-ant" not in text and "Task: " not in text.replace("Task: {prompt}", "")  # no task text, no keys
