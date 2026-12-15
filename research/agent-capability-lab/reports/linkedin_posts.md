# Five research posts (measured findings only)

Each post cites the result file it comes from. Benchmark numbers describe MCP-Atlas reference solutions, not production usage.

---

**1. How many MCP tools are there, really?**
We normalized 327,346 observed MCP tool definition records from four independent collections. They reduce to 294,839
distinct tool identities and 281,954 unique definitions. Collapsing byte-identical definitions alone would remove 5.6% of identity-level definition tokens (a hypothetical catalog rule, not an observed saving). Most server projects appear in only one collection, so collections
extend each other more than they confirm each other. Methods, data provenance and limitations are in the report.
*Source: results/e01_universe/ecosystem_statistics.json, results/e02_redundancy/redundancy_summary.json*

---

**2. Agents are handed far more tools than known solutions use.**
Across all 500 public MCP-Atlas tasks, each task enables a median of 15 tools, and the reference solution uses a median of
26.7% of them. 114 of the 220 tools are never called by any reference solution.
One trajectory per task is one valid solution, not the only one, but the gap is a reason to study selective tool exposure.
*Source: results/e04_utilization/utilization_summary.json*

---

**3. Multi-step tasks are multi-server tasks.**
495 of 500 MCP-Atlas reference solutions (99.0%) call tools on more than one server, and
436 pass a value from one call into a later call. Reference calls are concentrated: the top 10% of tools receive
55.0% of calls. This is benchmark design as much as agent behaviour.
*Source: results/e03_task_anatomy/task_summary.json, results/e04_utilization/utilization_summary.json*

---

**4. A small embedding model lost to BM25 for tool retrieval, and a hybrid won.**
Pre-registered, 400 held-out MCP-Atlas tasks, 220 candidate tools, prompt-only queries. Recall@10: BM25 over names, descriptions and schemas
25.3%; bge-small embeddings 21.4% (difference -3.9 pts, 95% CI [-6.2 pts, -1.5 pts]); hybrid
27.6% (vs best single +2.3 pts, Holm p = 0.013). A negative result for one small model on one benchmark, not a
verdict on embeddings.
*Source: results/e07_retrieval/statistical_analysis.json*

---

**5. Finding one right tool is easy. Finding all of them is not.**
On the same benchmark, the best method's recall@20 is 37.2%, but the complete reference tool set is
retrieved for at most 6.8% of tasks at K=20. And a prior that ignores the
prompt and just ranks tools by how often development-task solutions used them overtakes every prompt-based method from K=20 (44.0% recall).
Discovery systems should be judged on complete-set coverage and compared with a usage prior.
*Source: results/e07_retrieval/retrieval_summary.csv (exploratory finding)*
