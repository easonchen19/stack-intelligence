import "server-only";
import { catalogQuery as query } from "@/server/db/catalog-query";
import type { Candidate } from "@/builder/types";

/**
 * Candidate retrieval from the catalog. For each requested capability, the top
 * `perCapability` active servers mapped to it, in a fixed evidence order:
 * reviewed mapping, hosted endpoint, observed tools, domain-verified publisher,
 * registry completeness, recency, name. Local-only servers are retrieved too so
 * the result can say why they were excluded. Pinned servers are always loaded.
 */
const PER_CAPABILITY = 8;

export async function retrieveCandidates(
  capabilities: readonly string[],
  pinned: readonly string[] = [],
  perCapability = PER_CAPABILITY,
): Promise<Candidate[]> {
  if (capabilities.length === 0 && pinned.length === 0) return [];
  const names = await query<{ name: string }>(
    `with ranked as (
       select sc.server_name as name,
              row_number() over (
                partition by sc.capability
                order by (sc.method = 'curated') desc, s.has_remote desc,
                         exists (select 1 from tools t where t.server_name = s.name) desc,
                         (p.verification = 'domain') desc, s.completeness desc,
                         s.registry_updated_at desc nulls last, s.name
              ) as rn
       from server_capabilities sc
       join servers s on s.name = sc.server_name
       join publishers p on p.namespace = s.namespace
       where sc.capability = any($1::text[]) and s.status = 'active'
     )
     select distinct name from ranked where rn <= $2
     union
     select name from servers where name = any($3::text[])`,
    [capabilities, perCapability, pinned],
  );
  return loadCandidates(names.map((r) => r.name));
}

export async function loadCandidates(names: readonly string[]): Promise<Candidate[]> {
  if (names.length === 0) return [];
  const rows = await query<{
    name: string;
    title: string | null;
    description: string;
    version: string;
    namespace: string;
    verification: "domain" | "github";
    status: string;
    has_remote: boolean;
    remote_transports: string[];
    package_registries: string[];
    credentials_declared: boolean;
    completeness: number;
    source_url: string;
    mappings: Candidate["mappings"];
    tools: Candidate["tools"];
    tools_discovered_at: Date | null;
  }>(
    `select s.name, s.title, s.description, s.version, s.namespace, p.verification, s.status, s.has_remote,
            s.remote_transports, s.package_registries, s.credentials_declared, s.completeness, s.source_url,
            coalesce((select json_agg(json_build_object('capability', sc.capability, 'method', sc.method,
                        'evidence', sc.evidence) order by sc.capability)
                      from server_capabilities sc where sc.server_name = s.name), '[]') as mappings,
            coalesce((select json_agg(json_build_object(
                        'name', t.name, 'title', t.title, 'description', left(t.description, 300),
                        'readOnlyHint', case when jsonb_typeof(t.annotations -> 'readOnlyHint') = 'boolean'
                                             then (t.annotations ->> 'readOnlyHint')::boolean end,
                        'capabilities', coalesce((select json_agg(tc.capability order by tc.capability)
                                                  from tool_capabilities tc
                                                  where tc.server_name = t.server_name and tc.tool_name = t.name), '[]'))
                        order by t.name)
                      from tools t where t.server_name = s.name), '[]') as tools,
            (select max(discovered_at) from tools t where t.server_name = s.name) as tools_discovered_at
     from servers s join publishers p on p.namespace = s.namespace
     where s.name = any($1::text[])
     order by s.name`,
    [names],
  );
  return rows.map((r) => ({
    name: r.name,
    title: r.title,
    description: r.description,
    version: r.version,
    namespace: r.namespace,
    verification: r.verification,
    status: r.status,
    hasRemote: r.has_remote,
    remoteTransports: r.remote_transports,
    packageRegistries: r.package_registries,
    credentialsDeclared: r.credentials_declared,
    completeness: r.completeness,
    sourceUrl: r.source_url,
    mappings: r.mappings,
    tools: r.tools,
    toolsDiscoveredAt: r.tools_discovered_at ? new Date(r.tools_discovered_at).toISOString() : null,
  }));
}
