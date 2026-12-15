import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, securityHeaders } from "./security-headers";

const directive = (csp: string, name: string) => csp.split("; ").find((d) => d.startsWith(`${name} `)) ?? "";

describe("security headers", () => {
  it("production CSP keeps everything on this origin", () => {
    const csp = contentSecurityPolicy({ NODE_ENV: "production", VERCEL_ENV: "production" });
    expect(directive(csp, "default-src")).toBe("default-src 'self'");
    expect(directive(csp, "script-src")).toBe("script-src 'self' 'unsafe-inline'");
    expect(directive(csp, "connect-src")).toBe("connect-src 'self'");
    expect(directive(csp, "frame-ancestors")).toBe("frame-ancestors 'none'");
    expect(directive(csp, "object-src")).toBe("object-src 'none'");
    expect(directive(csp, "form-action")).toBe("form-action 'self'");
    expect(csp).toContain("upgrade-insecure-requests");
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).not.toContain("vercel.live");
  });

  it("connects to Mixpanel's API only when a Mixpanel token is configured", () => {
    const csp = contentSecurityPolicy({
      NODE_ENV: "production",
      VERCEL_ENV: "production",
      NEXT_PUBLIC_MIXPANEL_TOKEN: "t",
    });
    expect(directive(csp, "connect-src")).toBe("connect-src 'self' https://api-js.mixpanel.com");
    // The SDK is bundled: no third-party script host.
    expect(directive(csp, "script-src")).toBe("script-src 'self' 'unsafe-inline'");
  });

  it("allows Vercel's toolbar on preview deployments only", () => {
    const csp = contentSecurityPolicy({ NODE_ENV: "production", VERCEL_ENV: "preview" });
    expect(directive(csp, "script-src")).toContain("https://vercel.live");
    expect(directive(csp, "frame-src")).toBe("frame-src https://vercel.live");
  });

  it("local production runs are not upgraded to https; dev allows eval for tooling", () => {
    expect(contentSecurityPolicy({ NODE_ENV: "production" })).not.toContain("upgrade-insecure-requests");
    expect(directive(contentSecurityPolicy({ NODE_ENV: "development" }), "script-src")).toContain("'unsafe-eval'");
  });

  it("sets the standard hardening headers", () => {
    const h = Object.fromEntries(securityHeaders({ NODE_ENV: "production" }).map((x) => [x.key, x.value]));
    expect(h["X-Content-Type-Options"]).toBe("nosniff");
    expect(h["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["X-Frame-Options"]).toBe("DENY");
    expect(h["Permissions-Policy"]).toContain("camera=()");
  });
});
