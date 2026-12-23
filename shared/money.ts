export function parseMoneyToCents(input: unknown): number {
  if (typeof input === "number" && Number.isFinite(input)) {
    return Math.max(0, Math.round(input * 100));
  }
  let text = String(input ?? "").trim();
  if (!text) return 0;
  text = text.replace(/\s/g, "").replace(/R\$/gi, "");
  if (!text) return 0;
  if (text.includes(",")) {
    text = text.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(text)) {
    text = text.replace(/\./g, "");
  }
  const value = Number(text);
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.round(value * 100);
}

export function formatBRL(cents: number): string {
  const value = (Number.isFinite(cents) ? cents : 0) / 100;
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
