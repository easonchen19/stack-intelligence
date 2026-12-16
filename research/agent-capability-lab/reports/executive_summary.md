# Executive summary — Agent Capability Intelligence

*Generated 2026-12-16 · code `13e76f0712` · every value below is copied from `results/validation/findings_ledger.csv`.*

We combined four independent collections of MCP tool definitions, the Official MCP Registry, a historical change log and the 500 public MCP-Atlas tasks
to study the supply of agent tool capabilities, what realistic tasks use, and how well prompts alone can find the right tools.

## Findings ledger

1. **Observed MCP tool definitions collapse from records to fewer unique tool identities and definitions** — value 294839 (294839 / 327346). *reconciled (independent path).* Third-party-reported (Glama) rows are 53% of observed records; cross-source linking is exact-key only.
2. **Share of observed tool identities the lexical taxonomy could not classify** — value 0.4570 (134744 / 294839). *automated; taxonomy precision pending human review (capability_review_sample.csv).* Lexical rules favour precision over recall.
3. **MCP-Atlas reference solutions use a median of 4 tools out of 15 enabled** — value 0.2667 (unique reference tools (enabled) / unique enabled tools). *reconciled (independent path).* Mean 0.272, 95% bootstrap CI [0.266, 0.278]. Reference trajectories are one valid solution each.
4. **Reference calls concentrate on few tools; about half of the enabled tool universe is never called** — value 114 (114 / 220). *reconciled (independent path).* Top 10% of tools = 55.0% of calls; Gini 0.777. Benchmark usage, not market share.
5. **Almost every MCP-Atlas task's reference solution spans more than one server** — value 0.9900 (495 / 500). *reconciled (independent path).* Wilson 95% CI [0.977, 0.996]; reflects benchmark design.
6. **Value flow links consecutive calls in most tasks** — value 436 (436 / 500). *automated (edges checked against real call order).* Inferred from repeated values; chronology, not proven causality.
7. **Reference tools with a verified identity in the observed external catalog** — value 47 (47 / 106). *automated; entity resolution pending human review (matching_review_sample.csv).* Candidate identity adds 23.
8. **E07 H1: bm25_name_desc_schema vs bm25_name on recall@10 (environment B, 400 held-out tasks)** — value 0.0344 (0.2526 / 0.2182). *reconciled (independent path).* 95% CI [0.0103, 0.0583], Holm p 0.0198, supported=True. Known-reference relevance only.
9. **E07 H2: semantic vs bm25_name_desc_schema on recall@10 (environment B, 400 held-out tasks)** — value -0.0391 (0.2135 / 0.2526). *computed; summary means reconciled.* 95% CI [-0.062, -0.0154], Holm p 0.0040, supported=False. Known-reference relevance only.
10. **E07 H3: hybrid vs bm25_name_desc_schema on recall@10 (environment B, 400 held-out tasks)** — value 0.0231 (0.2758 / 0.2526). *reconciled (independent path).* 95% CI [0.0082, 0.039], Holm p 0.0128, supported=True. Known-reference relevance only.
11. **E07 H4: capability_aware vs hybrid on recall@10 (environment B, 400 held-out tasks)** — value 0.0107 (0.2865 / 0.2758). *computed; summary means reconciled.* 95% CI [-0.0003, 0.0224], Holm p 0.1172, supported=False. Known-reference relevance only.
12. **E07 H5: hybrid vs bm25_name_desc_schema on complete_coverage@20 (environment B, 400 held-out tasks)** — value 0.0150 (0.0650 / 0.0500). *computed; summary means reconciled.* 95% CI [-0.0075, 0.0375], Holm p 0.2632, supported=False. Known-reference relevance only.
13. **A tool-popularity prior fitted on 100 dev tasks out-recalls every prompt-based method at K=20 (exploratory)** — value 0.0682 (0.4404 / 0.3722). *exploratory (not pre-registered).* Benchmark tasks reuse a small set of tools; a prior learned on the benchmark exploits that.
14. **Servers whose observed tool set changed during the HISTOR window** — value 0.3854 (26054 / 67597). *automated.* 88.8% of change events had no server version change. Metadata only.
15. **Hypothetical tokens removable by collapsing identical definitions across identities** — value 0.0557 (2807172 / 50355501). *reconciled (independent path); hypothetical rule.* Not observed savings; no agent exposes the whole catalog. 2,807,172 tokens; identities without a schema fingerprint excluded.
16. **Tool identities whose exact definition is shared with at least one other identity** — value 0.1071 (31419 / 293490). *reconciled (independent path).* 10,661 shared definitions span >=2 providers. Cause (fork, template) not verified.
17. **Eval tasks with at least one reference tool findable in the observed catalog (natural coverage)** — value 384 (384 / 400). *automated.* All references mapped in 191 tasks; mean share mapped 0.765.
18. **Known-reference recall@10 collapses when the candidate pool grows from 220 benchmark tools to the 277k-definition catalog (exploratory)** — value 0.0454 (0.0454 / 0.2865). *reconciled (independent path); exploratory (not pre-registered).* 98.4% of top-10 candidates are unjudged and may be valid substitutes; lower bound on usefulness.
19. **Change in first-call accuracy from 5 to 50 tools shown, with similar distractors (N50 minus N5)** — value -0.1600 (0.4400 / 0.6000). *automated; single model; interval excludes zero; Holm p 0.0078.* 95% CI [-0.260, -0.060]. One model, one first call per task, 50 tasks; small samples give wide intervals.
20. **Change in first-call accuracy at 20 tools when distractors are similar rather than unrelated** — value -0.3600 (0.4600 / 0.8200). *automated; single model; interval excludes zero; Holm p 0.0005.* 95% CI [-0.520, -0.200]. One model, one first call per task, 50 tasks; small samples give wide intervals.
21. **Change in first-call accuracy when all 220 benchmark tools are shown instead of the task's enabled servers** — value -0.1400 (0.3600 / 0.5000). *automated; single model; interval excludes zero; Holm p 0.1309.* 95% CI [-0.260, -0.020]. One model, one first call per task, 50 tasks; small samples give wide intervals.
22. **Change in first-call accuracy with a 5-tool capability-aware shortlist instead of the task's enabled servers** — value -0.3200 (0.1800 / 0.5000). *automated; single model; interval excludes zero; Holm p 0.0006.* 95% CI [-0.460, -0.180]. One model, one first call per task, 50 tasks; small samples give wide intervals.
23. **Change in first-call accuracy when tool descriptions are cut to their first sentence (E09 main effect)** — value 0.0100 (0.5450 / 0.5350). *automated; single model; interval includes zero.* 95% CI [-0.015, 0.040]. Fractional factorial: aliased with the three-way interaction of the other factors.

## What was not done

- E08–E10 ran on one model only (claude-haiku-5-5); no other model was tested.
- Glama's API was not collected (key required).
- No human review yet: all review samples are prepared and unlabelled.

See `research_report.md` for the three reports, `methodology.md`, `limitations.md` and `reproducibility.md`.
