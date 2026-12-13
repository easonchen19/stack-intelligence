import { CodeBlock } from "@/components/code/code-block";
import { Notice } from "@/components/states/states";

const CONFIG = `{
  "mcpServers": {
    "my-research-stack": {
      "type": "http",
      "url": "https://gateway.example/mcp/stk_example0001",
      "headers": { "Authorization": "Bearer \${STACK_GATEWAY_TOKEN}" }
    }
  }
}`;

const TOOLS = `tools/list → 3 tools (of 7 available upstream)

a.search    ← Provider A   read-only
b.scrape    ← Provider B   read-only
c.query     ← Provider C   read-only

Not exposed: a.news, b.crawl, b.map, c.write`;

/** Illustrative preview of the planned gateway. Nothing here is a live endpoint. */
export function IntegrationPreview() {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <CodeBlock code={CONFIG} title="mcp.json (agent client configuration)" language="json" copy={false} />
        <CodeBlock code={TOOLS} title="What your agent sees" copy={false} />
      </div>
      <Notice title="Preview, not yet available">
        The gateway is in development. The domain, stack id and tool names above are placeholders. Upstream credentials
        will be stored server-side and never placed in client configuration.
      </Notice>
    </div>
  );
}
