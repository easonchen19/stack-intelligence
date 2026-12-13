import { describe, expect, it } from "vitest";
import { APPROVED_ENDPOINTS, checkEndpoint, isPrivateAddress } from "./discovery-policy";

const approved = [{ url: "https://mcp.example.com/mcp" }];

describe("checkEndpoint", () => {
  it("allows only exact approved endpoints", () => {
    expect(checkEndpoint("https://mcp.example.com/mcp", approved).ok).toBe(true);
    for (const url of [
      "http://mcp.example.com/mcp",
      "https://mcp.example.com/other",
      "https://mcp.example.com/mcp?x=1",
      "https://mcp.example.com.evil.test/mcp",
      "https://user:pw@mcp.example.com/mcp",
      "https://mcp.example.com:8443/mcp",
      "https://169.254.169.254/mcp",
      "https://[::1]/mcp",
      "file:///etc/passwd",
      "not a url",
    ]) {
      expect(checkEndpoint(url, approved), url).toMatchObject({ ok: false });
    }
  });

  it("has well-formed approved endpoints", () => {
    for (const e of APPROVED_ENDPOINTS) {
      expect(checkEndpoint(e.url).ok, e.url).toBe(true);
      expect(e.reason.length).toBeGreaterThan(10);
    }
  });
});

describe("isPrivateAddress", () => {
  it("blocks internal, loopback, link-local and reserved ranges", () => {
    for (const ip of [
      "10.1.2.3",
      "127.0.0.1",
      "169.254.169.254",
      "172.16.0.1",
      "172.31.255.255",
      "192.168.1.1",
      "100.64.0.1",
      "0.0.0.0",
      "::1",
      "::",
      "fd00::1",
      "fe80::1",
      "::ffff:127.0.0.1",
      "not-an-ip",
    ]) {
      expect(isPrivateAddress(ip), ip).toBe(true);
    }
  });

  it("allows public addresses", () => {
    for (const ip of ["8.8.8.8", "172.32.0.1", "1.1.1.1", "2606:4700:4700::1111"]) {
      expect(isPrivateAddress(ip), ip).toBe(false);
    }
  });
});
