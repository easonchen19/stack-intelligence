"use client";

import { useEffect } from "react";
import { track, type EventProps, type TrackableEvent } from "@/lib/analytics";

/** Reports one funnel event when the page that renders it is shown. Renders nothing. */
export function TrackEvent({ name, props }: { name: TrackableEvent; props?: EventProps }) {
  const serialized = JSON.stringify(props ?? {});
  useEffect(() => {
    track(name, JSON.parse(serialized) as EventProps);
  }, [name, serialized]);
  return null;
}
