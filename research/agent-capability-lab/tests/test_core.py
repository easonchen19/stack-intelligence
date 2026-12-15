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
                ".env", "configs/.env.local", "results/e08_e10_inference/plans/e08_pilot.jsonl", "model.onnx", "a/b/api_secret.txt"]:
        assert _match(rel, NEVER + RESULTS_EXCLUDE), rel
    for rel in ["results/e07_retrieval/retrieval_summary.csv", "reports/dashboard.html", "run.py", ".env.example"]:
        assert not _match(rel, NEVER + RESULTS_EXCLUDE), rel


def test_dashboard_template_has_data_slot_and_no_remote_assets():
    from pathlib import Path
    t = (Path(__file__).resolve().parents[1] / "visualization" / "dashboard_template.html").read_text()
    assert t.count("/*__DATA__*/null") == 1
    assert "http://" not in t.replace("http://www.w3.org/2000/svg", "") and "<script src" not in t and "<link " not in t
