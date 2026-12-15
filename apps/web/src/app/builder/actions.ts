"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { parseBuilderState } from "@/builder/state";
import { createStack, editCookieName, STACK_ID_RE, updateStack } from "@/server/builder/stacks";
import { previewWritesBlocked } from "@/server/preview-writes";
import { checkRateLimit, clientKey, LIMITS, writesAvailable } from "@/server/rate-limit";

/**
 * Save the builder's current state as a stack (or a new revision of a stack
 * this browser saved). The server recomputes the manifest from the state and
 * the catalog; the form carries only the builder query, never servers or tools.
 */
export async function saveStackAction(formData: FormData): Promise<void> {
  const raw = String(formData.get("query") ?? "").slice(0, 4000);
  const back = (notice: string) => redirect(`/builder?${raw ? `${raw}&` : ""}notice=${notice}`);
  if (!writesAvailable()) back("save-unavailable");
  if (previewWritesBlocked()) back("save-preview");

  const limit = await checkRateLimit(LIMITS.saveStack, clientKey(await headers()));
  if (!limit.ok) back("rate-limited");

  const params: Record<string, string[]> = {};
  for (const [k, v] of new URLSearchParams(raw)) (params[k] ??= []).push(v);
  const state = parseBuilderState(params);

  const jar = await cookies();
  const stackId = state.stack ?? "";
  const token = STACK_ID_RE.test(stackId) ? jar.get(editCookieName(stackId))?.value : undefined;

  const result = token ? await updateStack(stackId, token, state) : await createStack(state);
  if (!result.ok) back(result.status === 400 ? "nothing-to-save" : "save-failed");
  if (result.ok && result.editToken) {
    jar.set(editCookieName(result.id), result.editToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  if (result.ok) redirect(`/stacks/${result.id}?saved=${result.revision}`);
}
