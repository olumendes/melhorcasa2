export function clip(value: unknown, max: number): string {
  return String(value ?? "").trim().slice(0, max);
}

export function normalizeEmail(value: unknown): string {
  return clip(value, 160).toLowerCase();
}

export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function safeHttpUrl(value: unknown): string {
  const text = clip(value, 2000);
  if (/^https?:\/\//i.test(text)) return text;
  return "";
}

export function csvDelimiter(headerLine: string): "," | ";" {
  const commas = (headerLine.match(/,/g) || []).length;
  const semis = (headerLine.match(/;/g) || []).length;
  return semis > commas ? ";" : ",";
}

export function propertyPlace(property: {
  localizacao?: string;
  bairro?: string;
  cidade?: string;
  uf?: string;
}): string {
  const city = [property.bairro, property.cidade, property.uf].filter(Boolean).join(" · ");
  if (property.localizacao && city) return `${property.localizacao} — ${city}`;
  return property.localizacao || city || "Local não informado";
}

export function parseStringList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => clip(item, 80)).filter(Boolean).slice(0, 30);
  }
  const text = clip(value, 2000);
  if (!text) return [];
  if (text.startsWith("[")) {
    try {
      return parseStringList(JSON.parse(text));
    } catch {
      /* segue como texto */
    }
  }
  return text.split(/[,;]/).map((item) => item.trim()).filter(Boolean).slice(0, 30);
}
