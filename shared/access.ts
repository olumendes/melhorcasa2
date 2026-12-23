import type { SubscriptionStatus } from "./types";

export function hasAccess(
  status: SubscriptionStatus | string,
  trialEndsAt: string | null,
  now = Date.now(),
): boolean {
  if (status === "pending" || status === "blocked") return false;
  if (status === "active") return true;
  if (status === "trial") {
    if (!trialEndsAt) return true;
    const ends = new Date(trialEndsAt).getTime();
    return Number.isFinite(ends) && ends > now;
  }
  return false;
}
