/**
 * Heuristic detection of secret-like values. Used as a defence-in-depth check on
 * any payload that must never contain credentials: stack manifests, analytics
 * events, logs and public exports. It is not a substitute for keeping secrets
 * server-side and encrypted.
 */
export const SECRET_PATTERNS: readonly RegExp[] = [
  /\bsk-[A-Za-z0-9_-]{16,}/, // OpenAI / Anthropic style keys
  /\bsk-ant-[A-Za-z0-9_-]{16,}/,
  /\b(?:ghp|gho|ghu|ghs|ghr|github_pat)_[A-Za-z0-9_]{20,}/, // GitHub tokens
  /\bxox[abposr]-[A-Za-z0-9-]{10,}/, // Slack tokens
  /\bAKIA[0-9A-Z]{16}\b/, // AWS access key id
  /\bAIza[0-9A-Za-z_-]{35}\b/, // Google API key
  /\b(?:tvly|fc|exa)-[A-Za-z0-9_-]{16,}/, // common research-tool key prefixes
  /\bBearer\s+[A-Za-z0-9._~+/-]{16,}=*/i,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, // JWT
];

export function looksLikeSecret(value: string): boolean {
  return SECRET_PATTERNS.some((pattern) => pattern.test(value));
}

/** Recursively checks every string (keys and values) in a JSON-like value. */
export function containsSecretLikeValue(value: unknown, depth = 0): boolean {
  if (depth > 32) return false;
  if (typeof value === "string") return looksLikeSecret(value);
  if (Array.isArray(value)) return value.some((item) => containsSecretLikeValue(item, depth + 1));
  if (value !== null && typeof value === "object") {
    return Object.entries(value).some(
      ([key, item]) => looksLikeSecret(key) || containsSecretLikeValue(item, depth + 1),
    );
  }
  return false;
}
