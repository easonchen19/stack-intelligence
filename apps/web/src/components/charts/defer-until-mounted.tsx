"use client";

import { useSyncExternalStore, type ReactNode } from "react";

const subscribe = () => () => {};

/**
 * Renders children only in the browser. Recharts generates random SVG ids
 * during render, which must not run during prerendering. The placeholder
 * reserves the chart's height so nothing shifts when it mounts; the chart's
 * data table (rendered on the server) keeps every value accessible meanwhile.
 */
export function DeferUntilMounted({ height, children }: { height: number; children: ReactNode }) {
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  if (!mounted) return <div aria-hidden style={{ height }} className="w-full rounded-md bg-surface-2/40" />;
  return <>{children}</>;
}
