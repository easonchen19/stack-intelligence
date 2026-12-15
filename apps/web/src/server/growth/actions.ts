"use server";

import { headers } from "next/headers";
import { PREVIEW_WRITES_MESSAGE, previewWritesBlocked } from "@/server/preview-writes";
import { checkRateLimit, clientKey, LIMITS, writesAvailable } from "@/server/rate-limit";
import { submittedValues, type FormState } from "./form-state";
import {
  isHoneypotFilled,
  parsePublisherInquiry,
  parseSignup,
  savePublisherInquiry,
  saveSignup,
  sourcePath,
} from "./forms";

const UNAVAILABLE: FormState = {
  status: "error",
  message: "Sign-ups aren't available on this deployment yet. Nothing was saved.",
};
const PREVIEW: FormState = { status: "error", message: PREVIEW_WRITES_MESSAGE };
const FAILED: FormState = { status: "error", message: "Something went wrong and nothing was saved. Please try again." };
const RATE_LIMITED: FormState = {
  status: "error",
  message: "Too many submissions from your network in the last hour. Please try again later.",
};

export async function signupAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const parsed = parseSignup(fd);
  if (!parsed.ok)
    return {
      status: "error",
      message: "Please fix the highlighted fields.",
      fieldErrors: parsed.fieldErrors,
      values: submittedValues(fd, ["email", "role", "useCase", "interests"]),
    };
  const success: FormState = {
    status: "success",
    message: parsed.value.interests.includes("gateway_beta")
      ? `You're on the list. We'll write to ${parsed.value.email} when early access opens. Joining doesn't guarantee a place in the beta.`
      : `You're subscribed. We'll write to ${parsed.value.email} when we publish new research.`,
  };
  if (isHoneypotFilled(fd)) return success;
  if (!writesAvailable()) return UNAVAILABLE;
  if (previewWritesBlocked()) return PREVIEW;
  try {
    const limit = await checkRateLimit(LIMITS.signup, clientKey(await headers()));
    if (!limit.ok) return RATE_LIMITED;
    await saveSignup(parsed.value, sourcePath(fd));
    return success;
  } catch (err) {
    console.error("signup: save failed", err instanceof Error ? err.message : "unknown error");
    return FAILED;
  }
}

export async function publisherInquiryAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const parsed = parsePublisherInquiry(fd);
  if (!parsed.ok)
    return {
      status: "error",
      message: "Please fix the highlighted fields.",
      fieldErrors: parsed.fieldErrors,
      values: submittedValues(fd, ["company", "email", "serverUrl", "capabilities", "objective", "message"]),
    };
  const success: FormState = {
    status: "success",
    message: `Thanks, we received your inquiry. We read every submission, but we can't evaluate every server. If there's a fit, we'll reply to ${parsed.value.email}.`,
  };
  if (isHoneypotFilled(fd)) return success;
  if (!writesAvailable())
    return { status: "error", message: "Inquiries aren't available on this deployment yet. Nothing was saved." };
  if (previewWritesBlocked()) return PREVIEW;
  try {
    const limit = await checkRateLimit(LIMITS.publisherInquiry, clientKey(await headers()));
    if (!limit.ok) return RATE_LIMITED;
    await savePublisherInquiry(parsed.value);
    return success;
  } catch (err) {
    console.error("publisher inquiry: save failed", err instanceof Error ? err.message : "unknown error");
    return FAILED;
  }
}
