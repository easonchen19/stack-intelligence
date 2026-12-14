# Product

> Brand: **Optivio** (optivio.dev; working name was Stack Intelligence). Promise: *Every agent deserves the right tools.*
> Independent intelligence. Evidence-backed stacks. Seamless execution.

## Mission

Help AI agents select, compose, and execute the right external capabilities.

## Positioning

An independent technical research institution combined with a premium developer
platform. The website demonstrates our intelligence: visitors immediately
understand the value, explore real MCP tools, compare available evidence,
compose a stack, and see how to connect it to their agent.

**We are not** a generic MCP directory, a traditional marketplace, a
general-purpose agent builder, or a standalone observability platform.

## How the business evolves

1. **Independent research and benchmarking.** Optivio Lab runs real tasks against
   competing MCP tools and stacks and publishes the results.
2. **Evidence-backed recommendations.** Tool and stack recommendations are
   grounded in catalog data and measured evidence.
3. **Unified MCP integration and execution.** Customers connect one
   authenticated MCP endpoint that exposes their selected tools.
4. **Publisher intelligence and commercial distribution.** MCP publishers learn
   how agents discover, select, and use their tools.
5. **Usage-based execution infrastructure.** Recurring revenue from gateway
   execution.

## Customers

| Segment | Who | What they need |
| --- | --- | --- |
| Primary | AI agent builders, AI engineers, AI-native founders, developers building production agent apps | Choose tools with evidence, compose a minimal stack, connect it fast, see how it performs |
| Secondary | MCP publishers, DevRel teams, software companies seeking agent adoption | Independent evaluation, capability intelligence, adoption insight, distribution |

## Core experience: Compare → Compose → Connect

1. Describe what the agent needs to accomplish.
2. Discover relevant capabilities.
3. Compare competing tools and providers.
4. Review experimental evidence.
5. Customize a recommended stack.
6. Connect through one MCP endpoint.
7. Observe execution performance.

## Information architecture

| Area | Routes | Milestone |
| --- | --- | --- |
| Homepage | `/` | Public research |
| Explore | `/explore`, `/explore/[server]`, `/tools/[tool]`, `/capabilities/[capability]` | Public research |
| Benchmarks | `/benchmarks`, `/benchmarks/[category]`, `/benchmarks/[experiment]`, `/compare`, `/methodology` | Public research (methodology, in-progress state); measured results in Release 02 |
| Stack Builder | `/builder`, `/stacks`, `/stacks/[id]` | Public research |
| Research | `/research`, `/research/[slug]` | Public research |
| Publishers | `/publishers`, `/publishers/[slug]`, `/publishers/submit` | Public research |
| Connect | `/connect` (integration flow) | Functional MVP (private beta first) |
| Workspace | `/workspace/**` (stacks, executions, traces, settings, credentials) | Functional MVP |
| Supporting | `/docs`, `/privacy`, `/early-access` | Public research |

Primary navigation: Explore · Benchmarks · Stack Builder · Research · For
Publishers. Secondary: Documentation · Sign in · Get early access. Sign-in and
workspace actions appear only once that functionality is live.

## Releases

| Release | Name | Contents | Goal |
| --- | --- | --- | --- |
| 01 | **Optivio Research** | Public catalog, tool explorer, research reports, methodology, capability-based recommendations, publisher collaboration, early access | Establish credibility and acquire qualified builders |
| 02 | **Optivio Benchmarks** | Live experimental evidence, comparative performance, task-specific rankings, benchmark-backed recommendations | Influence real tool-selection decisions |
| 03 | **Optivio Gateway** | Customized virtual MCP servers, authenticated execution, client integrations, outcome analytics | Convert intelligence into recurring infrastructure usage |

### Launch scope matrix

| Feature | Public research launch | Full MVP |
| --- | --- | --- |
| Premium landing page | Required | Required |
| Real server and tool catalog | Required | Required |
| Interactive stack recommendations | Required | Required |
| Research publications | Required | Required |
| Benchmark methodology | Required | Required |
| Measured comparative benchmarks | As available | Required |
| Tool-level customization | Required | Required |
| Publisher inquiry form | Required | Required |
| Live MCP gateway | Private beta | Required |
| Workspace authentication | If enabled | Required |
| Execution analytics | Private beta | Required |
| Outcome intelligence | Optional | Initial implementation |
| Unified billing | Not needed | Later |

## North-star metric

**Weekly Verified Successful External Tasks:** distinct external tasks with
validated successful outcomes. It excludes internal experiments, duplicate
callbacks, and test traffic.

Supporting metrics: weekly retained execution workspaces, outcome verification
coverage, cost per successful task, and security violations.

## Brand personality

Independent, scientific, technical, transparent. Inspired by Linear's precision,
Vercel's developer experience, Artificial Analysis's research credibility, and
OpenRouter's infrastructure positioning. We copy none of their branding or
interfaces. Our charts, tool graphs, and benchmark evidence are the visual
identity. See [`DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md).
