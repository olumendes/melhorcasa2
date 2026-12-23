export type HotmartDecision = "active" | "past_due" | "canceled" | "ignore";

const ACTIVE = new Set([
  "PURCHASE_APPROVED",
  "PURCHASE_COMPLETE",
  "SUBSCRIPTION_RENEWAL",
  "SWITCH_PLAN",
]);

const CANCELED = new Set([
  "PURCHASE_CANCELED",
  "PURCHASE_REFUNDED",
  "PURCHASE_CHARGEBACK",
  "PURCHASE_PROTEST",
  "SUBSCRIPTION_CANCELLATION",
]);

const PAST_DUE = new Set(["PURCHASE_DELAYED", "PURCHASE_OVERDUE"]);

export function decideHotmartEvent(eventName: unknown, data: unknown, expectedProductId = ""): HotmartDecision {
  if (expectedProductId) {
    const product = (data as { product?: { id?: unknown; ucode?: unknown } } | null)?.product;
    const incoming = product?.id ?? product?.ucode;
    if (incoming != null && String(incoming) !== String(expectedProductId)) return "ignore";
  }
  const name = String(eventName ?? "").trim().toUpperCase();
  if (ACTIVE.has(name)) return "active";
  if (CANCELED.has(name)) return "canceled";
  if (PAST_DUE.has(name)) return "past_due";
  return "ignore";
}

export function hotmartEmail(data: unknown): string {
  const bag = (data ?? {}) as {
    buyer?: { email?: unknown };
    subscriber?: { email?: unknown };
    subscription?: { subscriber?: { email?: unknown } };
  };
  const raw = bag.buyer?.email || bag.subscription?.subscriber?.email || bag.subscriber?.email || "";
  return String(raw).trim().toLowerCase();
}

export function hotmartSubscriberCode(data: unknown): string | null {
  const bag = (data ?? {}) as {
    subscriber?: { code?: unknown };
    subscription?: { subscriber?: { code?: unknown } };
  };
  const code = bag.subscription?.subscriber?.code || bag.subscriber?.code;
  const text = String(code ?? "").trim();
  return text ? text.slice(0, 120) : null;
}
