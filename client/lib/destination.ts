import type { MeResponse } from "@shared/types";

export function pathAfterAuth(me: MeResponse, requested?: string): string {
  if (!me.account.access) {
    if (me.account.status === "pending" || me.account.status === "blocked") return "/acesso";
    return "/app/conta";
  }
  if (requested && requested.startsWith("/app")) return requested;
  return "/app";
}
