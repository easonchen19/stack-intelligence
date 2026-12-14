import { builderQuery, type BuilderState } from "@/builder/state";

/**
 * Hidden inputs that carry the current builder state through a GET form, so
 * a form that changes one thing (objective, added capability) keeps the rest.
 */
export function StateFields({ state, omit = [] }: { state: BuilderState; omit?: string[] }) {
  const entries = [...new URLSearchParams(builderQuery(state)).entries()].filter(([k]) => !omit.includes(k));
  return (
    <>
      {entries.map(([name, value], i) => (
        <input key={`${name}-${i}`} type="hidden" name={name} value={value} />
      ))}
    </>
  );
}
