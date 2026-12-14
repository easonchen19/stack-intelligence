/** Result of a form submission, rendered by the form component (client-safe). */
export type FormValues = Partial<Record<string, string | string[]>>;

export type FormState =
  | { status: "idle" }
  | { status: "success"; message: string }
  | { status: "error"; message: string; fieldErrors?: Partial<Record<string, string>>; values?: FormValues };

export const IDLE: FormState = { status: "idle" };

/** The submitted values, so a form keeps what the person typed when it shows errors. */
export function submittedValues(fd: FormData, keys: readonly string[]): FormValues {
  const out: FormValues = {};
  for (const key of keys) {
    const vals = fd
      .getAll(key)
      .filter((v): v is string => typeof v === "string")
      .map((v) => v.slice(0, 2000));
    out[key] = vals.length > 1 || key === "interests" || key === "capabilities" ? vals : (vals[0] ?? "");
  }
  return out;
}
