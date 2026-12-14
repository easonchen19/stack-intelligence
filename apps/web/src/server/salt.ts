/**
 * The salt for hashing client addresses (rate limits, anonymous event ids).
 *
 * Deployed environments must set SI_HASH_SALT. If it is missing there, this
 * returns null and every caller refuses to write (fail closed) rather than
 * hashing addresses with a public, guessable default. Local and CI runs, which
 * have no VERCEL_ENV, fall back to a fixed development salt.
 */
const DEV_SALT = "stack-intelligence-dev-salt";

export function hashSalt(env: Record<string, string | undefined> = process.env): string | null {
  const salt = env.SI_HASH_SALT?.trim();
  if (salt) return salt;
  return env.VERCEL_ENV ? null : DEV_SALT;
}

export class HashSaltMissingError extends Error {
  constructor() {
    super("SI_HASH_SALT is not set on this deployment");
    this.name = "HashSaltMissingError";
  }
}

/** Like hashSalt(), but throws instead of returning null. */
export function requireHashSalt(env: Record<string, string | undefined> = process.env): string {
  const salt = hashSalt(env);
  if (!salt) throw new HashSaltMissingError();
  return salt;
}
