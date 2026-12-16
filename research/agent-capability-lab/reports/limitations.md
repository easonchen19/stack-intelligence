# Limitations

1. **Collections are not a census.** Each collector reaches a different slice of the ecosystem (packages, remote endpoints, third-party reports). Counts
   describe what was observed, not what exists.
2. **Third-party reports.** Glama-reported definitions arrive via the MCP Research Alliance and are kept as a separate stream; they were not re-observed.
3. **Entity resolution is conservative.** Exact keys only; renamed or forked servers may be counted separately. Nothing is merged on description similarity.
4. **Lexical taxonomy.** A large share of tool identities is unclassified, and labels are unreviewed until the taxonomy review sample is labelled.
5. **Similarity is not equivalence.** Near-duplicate and "alternative" tools are review candidates, not validated substitutes.
6. **Benchmark evidence.** MCP-Atlas reference trajectories are one valid solution per task in a curated benchmark. They are not production telemetry,
   market share or customer demand.
7. **Incomplete relevance judgments.** Retrieval recall counts only known reference tools; unjudged candidates may be suitable.
8. **One embedding model, prompt-only queries.** Results may change with larger models or richer queries.
9. **Token estimates.** Definition tokens use o200k_base on our serialization and are not provider-billed tokens; no cost saving has been observed.
10. **One model, first call only.** E08–E10 measure one model (claude-haiku-5-5) choosing its first tool call on 50 held-out tasks. Multi-step success, other models and other prompts are untested; 50 tasks give wide intervals.
11. **Exploratory analyses.** Only environment B's five hypotheses were pre-registered; other comparisons are exploratory.
12. **No human review.** All review samples are pending; no inter-annotator agreement exists.
13. **Historical data.** HISTOR covers a fixed window; metadata changes are not evidence of functional change or security incidents.
14. **Restricted sources.** Cohere ATE (no declared licence) and Glama data are analysed but not redistributed; results include identifiers and statistics only.
