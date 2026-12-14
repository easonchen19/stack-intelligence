import { describe, expect, it } from "vitest";
import { isLocalDatabaseUrl, withVerifiedTls } from "./client";

describe("withVerifiedTls", () => {
  it("pins verify-full where pg would otherwise warn, keeping every other part", () => {
    const out = withVerifiedTls(
      "postgresql://user:npg_secret@ep-x.us-east-1.aws.neon.tech/db?sslmode=require&channel_binding=require",
    );
    const url = new URL(out);
    expect(url.searchParams.get("sslmode")).toBe("verify-full");
    expect(url.searchParams.get("channel_binding")).toBe("require");
    expect(url.username).toBe("user");
    expect(url.password).toBe("npg_secret");
    expect(url.hostname).toBe("ep-x.us-east-1.aws.neon.tech");
    expect(url.pathname).toBe("/db");
    expect(new URL(withVerifiedTls("postgres://h/db?sslmode=prefer")).searchParams.get("sslmode")).toBe("verify-full");
  });

  it("leaves URLs without a weaker mode untouched", () => {
    for (const url of [
      "postgres://postgres@127.0.0.1:54329/stack_intel",
      "postgres://u:p@h/db?sslmode=verify-full",
      "postgres://u:p@h/db?sslmode=disable",
      "not a url",
    ]) {
      expect(withVerifiedTls(url)).toBe(url);
    }
  });
});

describe("isLocalDatabaseUrl", () => {
  it("accepts loopback hosts only", () => {
    expect(isLocalDatabaseUrl("postgres://postgres@127.0.0.1:54329/x")).toBe(true);
    expect(isLocalDatabaseUrl("postgres://postgres@localhost/x")).toBe(true);
    expect(isLocalDatabaseUrl("postgres://u:p@ep-x.neon.tech/x")).toBe(false);
  });
});
