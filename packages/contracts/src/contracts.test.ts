import { describe, expect, it } from "vitest";
import {
  BenchmarkAggregate,
  EvidenceClaim,
  GrowthEvent,
  McpTool,
  Metric,
  Observation,
  RunRecord,
  StackManifest,
  containsSecretLikeValue,
  formatMetric,
  isPublishable,
  measured,
  publicationStatus,
  strongestEvidence,
  unknown,
} from "./index";

const NOW = "2026-12-13T00:00:00Z";
const registryObs = {
  sourceKind: "official_mcp_registry",
  sourceUrl: "https://registry.modelcontextprotocol.io/v0/servers",
  observedAt: NOW,
} as const;
const fixtureObs = { ...registryObs, sourceKind: "test_fixture", sourceUrl: "https://fixtures.invalid/x" } as const;

describe("provenance", () => {
  it("requires HTTPS sources and offset timestamps", () => {
    expect(Observation.safeParse(registryObs).success).toBe(true);
    expect(Observation.safeParse({ ...registryObs, sourceUrl: "http://example.com" }).success).toBe(false);
    expect(Observation.safeParse({ ...registryObs, observedAt: "2026-12-13" }).success).toBe(false);
  });

  it("never treats synthetic or mixed provenance as publishable", () => {
    expect(isPublishable([registryObs])).toBe(true);
    expect(isPublishable([fixtureObs])).toBe(false);
    expect(isPublishable([registryObs, fixtureObs])).toBe(false);
    expect(isPublishable([])).toBe(false);
  });
});

describe("metrics", () => {
  it("represents missing data as unknown, never zero", () => {
    const missing = unknown("not_reported_by_provider");
    expect(missing.status).toBe("unknown");
    expect(formatMetric(missing)).toBe("Unknown");
    expect(formatMetric(measured(0, "usd", 10))).toBe("$0.0000");
  });

  it("validates units, ranges and confidence intervals", () => {
    expect(Metric.safeParse({ status: "measured", value: 1.2, unit: "ratio", sampleSize: 10 }).success).toBe(false);
    expect(Metric.safeParse({ status: "measured", value: -1, unit: "ms", sampleSize: 10 }).success).toBe(false);
    expect(Metric.safeParse({ status: "measured", value: 0.5, unit: "ratio", sampleSize: 0 }).success).toBe(false);
    expect(() => measured(0.9, "ratio", 10, [0.6, 0.8])).toThrow();
    expect(formatMetric(measured(0.912, "ratio", 40, [0.8, 0.97]))).toBe("91.2%");
    expect(formatMetric(measured(6400, "ms", 40))).toBe("6.4s");
  });
});

describe("evidence", () => {
  it("requires benchmark claims to cite an experiment", () => {
    const bad = EvidenceClaim.safeParse({
      level: "benchmark_tested",
      statement: "Stack completed most tasks",
      refs: [{ kind: "capability_mapping", capabilityId: "cap_web_search" }],
    });
    expect(bad.success).toBe(false);

    const good = EvidenceClaim.safeParse({
      level: "benchmark_tested",
      statement: "Stack completed most tasks",
      refs: [{ kind: "experiment", experimentId: "exp_1", resultId: "agg_1" }],
    });
    expect(good.success).toBe(true);
  });

  it("defaults to candidate when nothing stronger is supported", () => {
    expect(strongestEvidence([])).toBe("candidate");
    expect(strongestEvidence([{ level: "community_observed" }, { level: "candidate" }])).toBe("community_observed");
  });
});

describe("stack manifest", () => {
  const base = {
    manifestVersion: 1,
    id: "stk_abc12345",
    revision: 1,
    name: "Company research",
    servers: [{ serverId: "srv_1", selectedTools: ["search"], credentialRef: "cred_abcdefghijkl" }],
    permissions: { allowWriteTools: false },
    evidence: [],
    createdAt: NOW,
    updatedAt: NOW,
  };

  it("accepts credential references", () => {
    expect(StackManifest.safeParse(base).success).toBe(true);
  });

  it("rejects raw secrets anywhere in the manifest", () => {
    const rawKey = { ...base, servers: [{ ...base.servers[0], credentialRef: "sk-live1234567890abcdef1234" }] };
    expect(StackManifest.safeParse(rawKey).success).toBe(false);
    const leakedInObjective = { ...base, objective: "use Bearer abcdefghijklmnopqrstuvwx" };
    expect(StackManifest.safeParse(leakedInObjective).success).toBe(false);
  });

  it("rejects duplicate servers and tools", () => {
    const dupServer = { ...base, servers: [base.servers[0], base.servers[0]] };
    expect(StackManifest.safeParse(dupServer).success).toBe(false);
    const dupTool = { ...base, servers: [{ serverId: "srv_1", selectedTools: ["a", "a"] }] };
    expect(StackManifest.safeParse(dupTool).success).toBe(false);
    const pending = { ...base, servers: [{ serverId: "com.neon/mcp", toolSelection: "pending_discovery" }] };
    expect(StackManifest.safeParse(pending).success).toBe(true);
    const pendingWithTools = { ...pending, servers: [{ ...pending.servers[0], selectedTools: ["run_sql"] }] };
    expect(StackManifest.safeParse(pendingWithTools).success).toBe(false);
    const explicitEmpty = { ...base, servers: [{ serverId: "srv_1", selectedTools: [] }] };
    expect(StackManifest.safeParse(explicitEmpty).success).toBe(false);
  });
});

describe("catalog", () => {
  it("requires object-typed tool input schemas", () => {
    const tool = {
      id: "tool_1",
      slug: "web-search",
      serverId: "srv_1",
      serverVersion: "1.0.0",
      name: "web_search",
      description: "Search the web",
      inputSchema: { type: "object", properties: { query: { type: "string" } } },
      capabilityIds: [],
      provenance: [{ ...registryObs, sourceKind: "tools_list_discovery" }],
    };
    expect(McpTool.safeParse(tool).success).toBe(true);
    expect(McpTool.safeParse({ ...tool, inputSchema: { type: "string" } }).success).toBe(false);
    expect(McpTool.safeParse({ ...tool, provenance: [] }).success).toBe(false);
  });
});

describe("experiments", () => {
  const unknownMetric = { status: "unknown", reason: "not_measured" } as const;

  it("requires a reason for excluded runs and internal origin for experiments", () => {
    const run = {
      runId: "run_1",
      experimentId: "exp_1",
      experimentType: "stack_performance",
      taskId: "task_1",
      taskVersion: "1",
      model: { provider: "anthropic", model: "example-model", version: "2026-01-01" },
      stackId: "stack_a",
      stackRevision: 1,
      origin: "internal_benchmark",
      dataClass: "controlled_experiment",
      presentedTools: ["search"],
      toolCalls: [],
      status: "excluded",
      outcome: "unknown",
      qualityScore: unknownMetric,
      latencyMs: unknownMetric,
      costUsd: unknownMetric,
      modelTokens: unknownMetric,
      evaluatorVersion: "eval-1",
      startedAt: NOW,
    };
    expect(RunRecord.safeParse(run).success).toBe(false);
    expect(RunRecord.safeParse({ ...run, exclusionReason: "Provider outage" }).success).toBe(true);
    expect(RunRecord.safeParse({ ...run, exclusionReason: "x", origin: "customer_production" }).success).toBe(false);
  });

  it("gates publication and ranking on data class and sample size", () => {
    const agg = {
      experimentId: "exp_1",
      benchmarkVersion: "0.1",
      taskCategory: "web_research",
      stackId: "stack_a",
      model: { provider: "p", model: "m", version: "v" },
      dataClass: "controlled_experiment",
      runsTotal: 12,
      runsIncluded: 10,
      runsExcluded: 2,
      completionRate: { status: "measured", value: 0.9, unit: "ratio", sampleSize: 10 },
      toolCallSuccessRate: unknownMetric,
      qualityScore: unknownMetric,
      latencyP50Ms: unknownMetric,
      latencyP95Ms: unknownMetric,
      costPerCompletedTaskUsd: unknownMetric,
      costPerSuccessfulTaskUsd: unknownMetric,
      retryRate: unknownMetric,
      computedAt: NOW,
    } as const;
    expect(BenchmarkAggregate.safeParse(agg).success).toBe(true);
    expect(BenchmarkAggregate.safeParse({ ...agg, runsTotal: 11 }).success).toBe(false);
    expect(
      BenchmarkAggregate.safeParse({
        ...agg,
        completionRate: { ...agg.completionRate, sampleSize: 11 },
      }).success,
    ).toBe(false);

    expect(publicationStatus(agg)).toBe("publishable_without_ranking");
    expect(publicationStatus({ ...agg, runsIncluded: 30 })).toBe("publishable");
    expect(publicationStatus({ ...agg, runsIncluded: 9 })).toBe("not_publishable");
    expect(publicationStatus({ ...agg, dataClass: "synthetic_demo", runsIncluded: 100 })).toBe("not_publishable");
  });
});

describe("analytics", () => {
  const event = {
    name: "intent_submitted",
    occurredAt: NOW,
    anonymousId: "anon_abcdefghijkl",
    path: "/builder",
    props: { example_task: "deep_research", from_homepage: true },
  };

  it("accepts minimal operational events", () => {
    expect(GrowthEvent.safeParse(event).success).toBe(true);
  });

  it("rejects confidential keys, query strings, unknown fields and secrets", () => {
    expect(GrowthEvent.safeParse({ ...event, props: { prompt: "research acme" } }).success).toBe(false);
    expect(GrowthEvent.safeParse({ ...event, props: { user_email: "a@b.co" } }).success).toBe(false);
    expect(GrowthEvent.safeParse({ ...event, path: "/builder?q=secret" }).success).toBe(false);
    expect(GrowthEvent.safeParse({ ...event, extra: 1 }).success).toBe(false);
    expect(GrowthEvent.safeParse({ ...event, props: { label: "ghp_abcdefghijklmnopqrstuvwxyz12" } }).success).toBe(
      false,
    );
  });
});

describe("secret detection", () => {
  it("finds secrets nested in keys and values", () => {
    expect(containsSecretLikeValue({ a: [{ b: "AKIAABCDEFGHIJKLMNOP" }] })).toBe(true);
    expect(containsSecretLikeValue({ "sk-abcdefghijklmnopqrstu": 1 })).toBe(true);
    expect(containsSecretLikeValue({ a: "ordinary text about sk- prefixes" })).toBe(false);
  });
});
