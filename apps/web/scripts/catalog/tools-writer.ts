import { query, withTransaction } from "../../src/server/db/client";
import { classifyText, toolClassificationText } from "../../src/catalog/classify";
import { CURATED_TOOL_CAPABILITIES } from "../../src/catalog/curated";
import type { DiscoveryResult } from "./discover";
import type { SourceId } from "../../src/server/catalog/writer";

/**
 * Replaces the observed tool list of one server atomically: tools no longer
 * listed are removed, the rest upserted, and capability mappings re-derived.
 */
export async function replaceServerTools(
  serverName: string,
  serverVersion: string,
  result: DiscoveryResult,
  sourceId: SourceId,
  discoveredAt = new Date(),
): Promise<number> {
  return withTransaction(async (client) => {
    const names = result.tools.map((t) => t.name);
    await client.query("delete from tools where server_name = $1 and not (name = any($2::text[]))", [
      serverName,
      names,
    ]);
    for (const tool of result.tools) {
      await client.query(
        `insert into tools (server_name, name, source_id, title, description, input_schema, output_schema, annotations,
           server_version, server_reported_version, protocol_version, endpoint_url, discovered_at, content_hash)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         on conflict (server_name, name) do update set source_id = excluded.source_id, title = excluded.title,
           description = excluded.description, input_schema = excluded.input_schema,
           output_schema = excluded.output_schema, annotations = excluded.annotations,
           server_version = excluded.server_version, server_reported_version = excluded.server_reported_version,
           protocol_version = excluded.protocol_version, endpoint_url = excluded.endpoint_url,
           discovered_at = excluded.discovered_at, content_hash = excluded.content_hash`,
        [
          serverName,
          tool.name,
          sourceId,
          tool.title,
          tool.description,
          JSON.stringify(tool.inputSchema),
          tool.outputSchema ? JSON.stringify(tool.outputSchema) : null,
          tool.annotations ? JSON.stringify(tool.annotations) : null,
          serverVersion,
          result.serverReportedVersion,
          result.protocolVersion,
          result.endpoint,
          discoveredAt,
          tool.contentHash,
        ],
      );
      await client.query("delete from tool_capabilities where server_name = $1 and tool_name = $2", [
        serverName,
        tool.name,
      ]);
      const curated = CURATED_TOOL_CAPABILITIES[`${serverName}/${tool.name}`];
      const mappings = curated
        ? curated.map((c) => ({ capability: c.capability, method: "curated", evidence: c.note }))
        : classifyText(toolClassificationText(tool)).map((m) => ({ ...m, method: "keyword" }));
      for (const m of mappings) {
        await client.query(
          `insert into tool_capabilities (server_name, tool_name, capability, method, evidence)
           values ($1, $2, $3, $4, $5) on conflict do nothing`,
          [serverName, tool.name, m.capability, m.method, m.evidence],
        );
      }
    }
    return result.tools.length;
  });
}

/** Empties catalog data. Only ever called for local databases (fixture loads). */
export async function resetLocalCatalog(): Promise<void> {
  await query(
    // Saved stacks and rate-limit counters are reset too, so local test runs start clean.
    "truncate tool_capabilities, tools, server_capabilities, servers, publishers, ingestion_runs, stack_revisions, stacks, rate_limits restart identity",
  );
}
