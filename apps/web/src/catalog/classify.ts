import { CAPABILITIES, type CapabilityDef } from "./taxonomy";

/**
 * Keyword classifier: maps publisher-supplied text to capabilities.
 * Deterministic and explainable: each match records the terms that matched.
 */

export interface CapabilityMatch {
  capability: string;
  /** Matched terms, lowercased, at most three. */
  evidence: string;
}

const compiled = new Map<string, RegExp>();

function patternFor(def: CapabilityDef): RegExp {
  let re = compiled.get(def.slug);
  if (!re) {
    re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${def.keywords.join("|")})(?![\\p{L}\\p{N}])`, "giu");
    compiled.set(def.slug, re);
  }
  re.lastIndex = 0;
  return re;
}

export function classifyText(text: string): CapabilityMatch[] {
  const haystack = text.replace(/[_]+/g, " ");
  const matches: CapabilityMatch[] = [];
  for (const def of CAPABILITIES) {
    const terms = new Set<string>();
    for (const m of haystack.matchAll(patternFor(def))) {
      terms.add(m[0].toLowerCase().replace(/\s+/g, " "));
      if (terms.size >= 3) break;
    }
    if (terms.size > 0) matches.push({ capability: def.slug, evidence: [...terms].join(", ") });
  }
  return matches;
}

/** Text used to classify a registry server: title, readable name, description. */
export function serverClassificationText(server: { name: string; title: string | null; description: string }): string {
  const readableName = (server.name.split("/")[1] ?? "").replace(/[-_.]+/g, " ");
  return [server.title ?? "", readableName, server.description].join(" \n ");
}

export function toolClassificationText(tool: { name: string; title?: string | null; description: string }): string {
  return [tool.title ?? "", tool.name.replace(/[-_.]+/g, " "), tool.description].join(" \n ");
}
