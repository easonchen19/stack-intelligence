# Data dictionary

Generated from the parquet files in `data/normalized/`. Row counts are as built; see `source_manifest.json` for source revisions.

## servers.parquet (703,549 rows)

One row per server observation per source (registry version, package snapshot, endpoint probe, or reported listing). Never merged across sources; `observation_type` says what kind of evidence it is.

| column | type |
|---|---|
| `server_record_id` | String |
| `source_id` | String |
| `source_revision` | String |
| `native_key` | String |
| `observation_type` | String |
| `name` | String |
| `registry_name` | String |
| `version` | String |
| `package_key` | String |
| `package_version` | String |
| `repository` | String |
| `endpoint` | String |
| `endpoint_host` | String |
| `transport` | String |
| `status` | String |
| `requires_auth` | Boolean |
| `tool_count` | Int64 |
| `observed_at` | String |
| `description` | String |
| `delisted` | Boolean |
| `is_latest` | Boolean |
| `provider_id` | String |
| `provider_method` | String |
| `server_project_id` | String |
| `match_level` | Int8 |
| `match_key_type` | String |
| `match_key_value` | String |
| `match_class` | String |
| `n_ambiguous_keys` | Int64 |
| `project_sources` | List(String) |
| `project_records` | UInt32 |
| `project_provider_id` | String |
| `project_provider_method` | String |

## server_identifiers.parquet (1,666,982 rows)

Exact identity keys extracted per server record (registry_name, package, repository, endpoint) used by entity resolution.

| column | type |
|---|---|
| `server_record_id` | String |
| `key_type` | String |
| `key_value` | String |
| `key_version` | String |

## server_projects.parquet (281,431 rows)

Entity-resolved server projects: union of records linked by exact keys (levels 1-4). Ambiguous keys never link.

| column | type |
|---|---|
| `server_project_id` | String |
| `n_records` | UInt32 |
| `sources` | List(String) |
| `registry_name` | String |
| `package_key` | String |
| `repository` | String |
| `provider_id` | String |
| `n_endpoints` | UInt32 |
| `n_registry_versions` | UInt32 |

## providers.parquet (152,943 rows)

Publisher/provider identities, derived in order: registry namespace, repository owner, io.github namespace, npm scope, declared publisher, endpoint domain.

| column | type |
|---|---|
| `provider_id` | String |
| `n_server_projects` | UInt32 |
| `n_server_records` | UInt32 |
| `sources` | List(String) |
| `identity_method` | String |

## cross_source_matches.parquet (750,529 rows)

Every server-level and definition-level (L5 fingerprint) match with method, score, evidence, confidence and review status (verified / high_confidence_candidate / ambiguous / unmatched).

| column | type |
|---|---|
| `server_record_id` | String |
| `source_id` | String |
| `server_project_id` | String |
| `match_level` | Int8 |
| `match_key_type` | String |
| `match_key_value` | String |
| `match_class` | String |
| `matched_source_id` | String |
| `matching_method` | String |
| `matching_score` | Float64 |
| `evidence` | String |
| `confidence_level` | String |
| `review_status` | String |
| `entity_level` | String |

## ambiguous_identity_keys.parquet (37,045 rows)

Identity keys that would join records naming different registry names or packages (forks, monorepos, generic packages); excluded from linking.

| column | type |
|---|---|
| `key_type` | String |
| `key_value` | String |
| `n_records` | Int64 |
| `n_names` | UInt32 |
| `n_pkgs` | UInt32 |
| `n_repos` | UInt32 |
| `n_rejected` | Int64 |
| `fully_ambiguous` | Boolean |

## tools.parquet (1,023,857 rows)

One row per observed tool definition per source. `observation_type`: introspected (live tools/list), third_party_reported (Glama-reported via MRA), documentation_extracted (ATE), benchmark_enabled_name (MCP-Atlas names).

| column | type |
|---|---|
| `tool_record_id` | String |
| `source_id` | String |
| `source_revision` | String |
| `server_record_id` | String |
| `observation_type` | String |
| `tool_name` | String |
| `description` | String |
| `input_schema` | String |
| `schema_status` | String |
| `schema_parse_method` | String |
| `observed_at` | String |
| `tdqs_grade` | String |
| `has_output_schema` | Boolean |
| `definition_fp` | String |
| `name_desc_fp` | String |
| `schema_fp` | String |
| `param_names` | List(String) |
| `n_params` | Int64 |
| `n_required` | Int64 |
| `desc_chars` | Int64 |
| `description_missing` | Boolean |
| `def_tokens` | Int64 |
| `desc_tokens` | Int64 |

## tool_versions.parquet (303,959 rows)

Distinct definition versions per (server project, tool name), with first/last observation and source list.

| column | type |
|---|---|
| `server_project_id` | String |
| `tool_name` | String |
| `definition_fp` | String |
| `n_observations` | UInt32 |
| `sources` | List(String) |
| `first_observed` | String |
| `last_observed` | String |
| `n_definition_versions` | UInt32 |
| `tool_identity_id` | String |

## tool_record_projects.parquet (1,023,857 rows)

Tool record to server project link.

| column | type |
|---|---|
| `tool_record_id` | String |
| `server_project_id` | String |

## capabilities.parquet (75 rows)

Taxonomy nodes (parents and leaves) with version and the lexical rule used.

| column | type |
|---|---|
| `capability_id` | String |
| `parent_id` | String |
| `level` | Int64 |
| `label` | String |
| `evolved_from_evidence` | Boolean |
| `pattern` | String |
| `taxonomy_version` | String |

## tool_capabilities.parquet (1,222,408 rows)

Multi-label tool-to-capability assignments with matched terms as evidence; `unclassified` when no rule fires.

| column | type |
|---|---|
| `tool_record_id` | String |
| `evidence` | String |
| `capability_id` | String |
| `parent_id` | String |
| `method` | String |
| `taxonomy_version` | String |

## tool_attributes.parquet (1,023,857 rows)

Per-tool capability attributes: action, target entity, read/write class, output type, auth requirement.

| column | type |
|---|---|
| `tool_record_id` | String |
| `n_required` | Int64 |
| `param_names` | List(String) |
| `has_output_schema` | Boolean |
| `action` | String |
| `action_verb` | String |
| `target_entity` | String |
| `read_write` | String |
| `output_type` | String |
| `server_requires_auth` | Boolean |
| `taxonomy_version` | String |

## tasks.parquet (19,296 rows)

Demand-side tasks across cohorts. MCP-Atlas = benchmark reference trajectories; ATE = O*NET occupational statements with inferred tool matching (not telemetry).

| column | type |
|---|---|
| `task_id` | String |
| `cohort` | String |
| `prompt` | String |
| `prompt_sha256` | String |
| `evidence_type` | String |
| `soc_code` | String |
| `occupation_title` | String |
| `software_performable` | Boolean |
| `n_enabled_tools` | Int64 |
| `n_reference_calls` | Int64 |
| `n_unique_reference_tools` | Int64 |
| `n_reference_servers` | Int64 |

## task_capability_mapping.parquet (22,968 rows)

Task-to-capability links: from reference tools (Atlas) or prompt lexical rules (Atlas and ATE).

| column | type |
|---|---|
| `task_id` | String |
| `capability_id` | String |
| `parent_id` | String |
| `method` | String |
| `taxonomy_version` | String |
| `evidence` | String |
| `cohort` | String |

## atlas_tasks.parquet (500 rows)

MCP-Atlas task-level counts (enabled tools, reference calls, servers, claims).

| column | type |
|---|---|
| `task_id` | String |
| `source_row` | Int64 |
| `cohort` | String |
| `prompt` | String |
| `prompt_sha256` | String |
| `n_enabled_tools` | Int64 |
| `n_enabled_listed` | Int64 |
| `n_reference_calls` | Int64 |
| `n_unique_reference_tools` | Int64 |
| `n_reference_servers` | Int64 |
| `n_claims` | Int64 |
| `claims_parse_method` | String |
| `n_reference_tools_not_enabled` | Int64 |
| `n_enabled_object_entries` | Int64 |

## atlas_exposure.parquet (7,598 rows)

Each tool enabled for each Atlas task (the exposure set), with server and harness membership.

| column | type |
|---|---|
| `task_id` | String |
| `tool_name` | String |
| `position` | Int64 |
| `server_key` | String |
| `upstream_tool_name` | String |
| `server_in_harness` | Boolean |

## reference_invocations.parquet (2,423 rows)

Each reference tool call in Atlas trajectories, in order, with argument and output sizes (arguments kept as JSON, never executed).

| column | type |
|---|---|
| `task_id` | String |
| `call_order` | Int64 |
| `message_index` | Int64 |
| `parallel_index` | Int64 |
| `parallel_group_size` | Int64 |
| `call_id` | String |
| `tool_name_raw` | String |
| `tool_name` | String |
| `renamed_by_harness_map` | Boolean |
| `server_key` | String |
| `upstream_tool_name` | String |
| `in_enabled_raw` | Boolean |
| `in_enabled` | Boolean |
| `arguments_json` | String |
| `arguments_status` | String |
| `n_arguments` | Int64 |
| `argument_bytes` | Int64 |
| `has_output` | Boolean |
| `output_bytes` | Int64 |
| `output_error_signal` | Boolean |

## atlas_dependencies.parquet (1,636 rows)

Inferred value-flow edges: a later call's argument contains a value first seen in an earlier call's output. Chronology plus value reuse, not proven causality.

| column | type |
|---|---|
| `task_id` | String |
| `from_call` | Int64 |
| `to_call` | Int64 |
| `from_tool` | String |
| `to_tool` | String |
| `evidence_value_sha256` | String |
| `n_values` | Int64 |
| `dependency_type` | String |

## atlas_claims.parquet (1,952 rows)

Ground-truth final-answer claims per Atlas task.

| column | type |
|---|---|
| `task_id` | String |
| `claim_index` | Int64 |
| `claim` | String |
| `parse_method` | String |

## atlas_harness_servers.parquet (36 rows)

The 36 servers in the official MCP-Atlas harness template, with pinned package versions or git commits.

| column | type |
|---|---|
| `server_key` | String |
| `command` | String |
| `package_key` | String |
| `package_version` | String |
| `repository` | String |
| `git_commit` | String |
| `required_env` | List(String) |
| `harness_commit` | String |

## atlas_tool_definitions.parquet (220 rows)

Best available definition per Atlas tool, by tier: exact_version, nearest_version, same_package_other, third_party_reported, name_lineage_candidate, name_only.

| column | type |
|---|---|
| `tool_name` | String |
| `server_key` | String |
| `upstream_tool_name` | String |
| `server_in_harness` | Boolean |
| `pinned_package` | String |
| `pinned_version` | String |
| `definition_tier` | String |
| `tier_rank` | Int64 |
| `definition_source` | String |
| `definition_tool_record_id` | String |
| `observed_versions` | String |
| `description` | String |
| `input_schema` | String |
| `definition_fp` | String |
| `def_tokens` | Int64 |

## atlas_tool_capabilities.parquet (287 rows)

Capability labels of the 220 Atlas tools.

| column | type |
|---|---|
| `tool_name` | String |
| `evidence` | String |
| `capability_id` | String |
| `parent_id` | String |
| `method` | String |
| `taxonomy_version` | String |

## ate_tasks.parquet (18,796 rows)

Cohere ATE O*NET task statements (used only as a separate comparison cohort).

| column | type |
|---|---|
| `task_id` | String |
| `prompt` | String |
| `soc_code` | String |
| `occupation_title` | String |
| `software_performable` | Boolean |
| `cohort` | String |
