import { describe, expect, it } from "vitest";
import { hashSalt, HashSaltMissingError, requireHashSalt } from "./salt";

describe("address-hashing salt", () => {
  it("uses the configured salt", () => {
    expect(hashSalt({ SI_HASH_SALT: "abc", VERCEL_ENV: "production" })).toBe("abc");
  });

  it("fails closed on a deployment without a salt", () => {
    expect(hashSalt({ VERCEL_ENV: "production" })).toBeNull();
    expect(hashSalt({ VERCEL_ENV: "preview", SI_HASH_SALT: "  " })).toBeNull();
    expect(() => requireHashSalt({ VERCEL_ENV: "production" })).toThrow(HashSaltMissingError);
  });

  it("falls back to a development salt only off Vercel", () => {
    expect(hashSalt({})).toBe("stack-intelligence-dev-salt");
  });
});
