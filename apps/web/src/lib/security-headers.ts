/**
 * HTTP security headers for every response (wired up in next.config.ts).
 *
 * The Content-Security-Policy is static rather than nonce-based: nonces need
 * every page rendered per request, which Partial Prerendering rules out (see
 * the Next.js CSP guide). `'unsafe-inline'` for scripts covers the theme
 * bootstrap in the root layout and Next's inline payload scripts; everything
 * else is locked to this origin. The site loads no third-party scripts,
 * fonts, images or frames. The one third-party connection is Mixpanel's API,
 * allowed only when a Mixpanel token is configured (and used only after the
 * visitor allows analytics; the SDK itself is bundled, not loaded from a CDN).
 *
 * Read at build time, so environment changes need a redeploy.
 */
export interface HeaderEnv {
  NODE_ENV?: string;
  VERCEL_ENV?: string;
  NEXT_PUBLIC_MIXPANEL_TOKEN?: string;
}

export function contentSecurityPolicy(env: HeaderEnv): string {
  const dev = env.NODE_ENV === "development";
  const deployed = Boolean(env.VERCEL_ENV);
  // Vercel injects its feedback toolbar into preview deployments only.
  const preview = env.VERCEL_ENV === "preview";
  const live = preview ? " https://vercel.live" : "";
  const mixpanel = env.NEXT_PUBLIC_MIXPANEL_TOKEN ? " https://api-js.mixpanel.com" : "";

  const directives: string[] = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}${live}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${preview ? " https://vercel.live https://vercel.com" : ""}`,
    `font-src 'self'${preview ? " https://vercel.live https://assets.vercel.com" : ""}`,
    `connect-src 'self'${mixpanel}${dev ? " ws:" : ""}${preview ? " https://vercel.live wss://ws-us3.pusher.com" : ""}`,
    `frame-src ${preview ? "https://vercel.live" : "'none'"}`,
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
  // Local production runs (e2e on http://127.0.0.1) must not be upgraded to https.
  if (deployed) directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}

export function securityHeaders(env: HeaderEnv): { key: string; value: string }[] {
  return [
    { key: "Content-Security-Policy", value: contentSecurityPolicy(env) },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
    },
    // HSTS is set by Vercel on every *.vercel.app and custom domain response
    // (max-age=63072000; includeSubDomains; preload), so it isn't repeated here.
  ];
}
