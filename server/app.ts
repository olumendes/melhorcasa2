import { Hono } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { DEFAULT_ADMIN_EMAIL, DEFAULT_WHATSAPP_NUMBER } from "../shared/contact";
import { PLAN } from "../shared/plans";
import { safeEqual } from "./crypto";
import { DEMO } from "./demo";
import type { SqlDb } from "./db";
import { HttpError } from "./http-error";
import { applySchema } from "./migrate";
import { seedDemoData } from "./seed";
import {
  applyHotmartEvent,
  authenticate,
  clearReaction,
  createClient,
  createLead,
  createProperty,
  deleteClient,
  deleteProperty,
  deletePropertyPhoto,
  deleteSession,
  depositSavings,
  draftFromBody,
  getSavings,
  importProperties,
  readPropertyPhoto,
  listAccountsForAdmin,
  listAlerts,
  listClients,
  listLeads,
  listProperties,
  login,
  markAlertRead,
  markAllAlertsRead,
  registerOwner,
  reorderProperties,
  savePropertyPhoto,
  setAccountAccess,
  setReaction,
  setSavingsGoal,
  toMe,
  updateClient,
  updateProperty,
  type AuthContext,
} from "./store";

export interface AppOptions {
  seedDemo?: boolean;
  hotmartHottok?: string;
  hotmartCheckoutUrl?: string;
  hotmartProductId?: string;
  adminEmails?: string;
  whatsappNumber?: string;
}

type Env = { Variables: { auth: AuthContext | null } };

function parseEmails(value?: string): string[] {
  return (value || "").split(",").map((item) => item.trim().toLowerCase()).filter(Boolean);
}

function readToken(c: { req: { header: (name: string) => string | undefined } }): string {
  const header = c.req.header("authorization") || "";
  if (header.toLowerCase().startsWith("bearer ")) return header.slice(7).trim();
  return getCookie(c as never, "mc_session") || "";
}

function writeSession(c: { req: { url: string } }, token: string, maxAge: number) {
  const secure = new URL(c.req.url).protocol === "https:";
  setCookie(c as never, "mc_session", token, {
    httpOnly: true,
    path: "/",
    sameSite: "Lax",
    maxAge,
    secure,
  });
}

async function readBody(c: { req: { json: () => Promise<unknown> } }): Promise<Record<string, unknown>> {
  const data = await c.req.json().catch(() => null);
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new HttpError(400, "JSON inválido");
  return data as Record<string, unknown>;
}

export function createApp(db: SqlDb, options: AppOptions = {}) {
  const adminEmails = parseEmails(options.adminEmails);
  if (!adminEmails.includes(DEFAULT_ADMIN_EMAIL)) adminEmails.push(DEFAULT_ADMIN_EMAIL);
  if (options.seedDemo && !adminEmails.includes(DEMO.email)) adminEmails.push(DEMO.email);
  const checkoutUrl = options.hotmartCheckoutUrl || "";
  const whatsappNumber = String(options.whatsappNumber || "").replace(/\D/g, "") || DEFAULT_WHATSAPP_NUMBER;
  const ready = applySchema(db).then(() => (options.seedDemo ? seedDemoData(db, adminEmails) : undefined));

  const app = new Hono<Env>();

  app.use("*", async (c, next) => {
    await ready;
    c.header("Cache-Control", "no-store");
    const length = Number(c.req.header("content-length") || 0);
    if (length > 8_000_000) return c.json({ error: "Pedido grande demais" }, 413);
    const token = readToken(c);
    c.set("auth", token ? await authenticate(db, token, adminEmails) : null);
    await next();
  });

  app.onError((error, c) => {
    if (error instanceof HttpError) {
      return c.json({ error: error.message, code: error.code }, error.status as 400);
    }
    console.error("Erro interno na API", error instanceof Error ? error.message : error);
    return c.json({ error: "Erro interno" }, 500);
  });

  app.notFound((c) => c.json({ error: "Não encontrado" }, 404));

  const guard = (c: { get: (key: "auth") => AuthContext | null }) => {
    const auth = c.get("auth");
    if (!auth) throw new HttpError(401, "Faça login para continuar");
    if (!auth.account.access) throw new HttpError(402, "A assinatura não está ativa", "subscription_inactive");
    return auth;
  };

  app.get("/api/health", (c) => c.json({ ok: true, product: "Melhor Casa" }));

  app.get("/api/config", (c) => {
    const host = new URL(c.req.url).hostname;
    const local = host === "localhost" || host === "127.0.0.1" || host === "::1";
    return c.json({
      productName: "Melhor Casa",
      plan: PLAN,
      checkoutUrl,
      trialDays: PLAN.trialDays,
      whatsappNumber,
      demo: options.seedDemo && local
        ? {
            email: DEMO.email,
            password: DEMO.password,
            clientEmail: DEMO.clientEmail,
            clientPassword: DEMO.clientPassword,
          }
        : null,
    });
  });

  app.post("/api/auth/register", async (c) => {
    const auth = await registerOwner(db, await readBody(c), adminEmails);
    writeSession(c, auth.token, 60 * 60 * 24 * 30);
    return c.json({ token: auth.token, ...toMe(auth, checkoutUrl) }, 201);
  });

  app.post("/api/auth/login", async (c) => {
    const auth = await login(db, await readBody(c), adminEmails);
    writeSession(c, auth.token, 60 * 60 * 24 * 30);
    return c.json({ token: auth.token, ...toMe(auth, checkoutUrl) });
  });

  app.post("/api/auth/logout", async (c) => {
    await deleteSession(db, readToken(c));
    writeSession(c, "", 0);
    return c.json({ ok: true });
  });

  app.get("/api/auth/me", (c) => {
    const auth = c.get("auth");
    if (!auth) return c.json({ user: null });
    return c.json(toMe(auth, checkoutUrl));
  });

  app.post("/api/leads", async (c) => c.json(await createLead(db, await readBody(c)), 201));

  app.get("/api/admin/leads", async (c) => {
    const auth = c.get("auth");
    if (!auth) throw new HttpError(401, "Faça login para continuar");
    if (!auth.isAdmin) throw new HttpError(403, "Sem acesso a estes pedidos");
    return c.json({ leads: await listLeads(db) });
  });

  app.get("/api/admin/accounts", async (c) => {
    const auth = c.get("auth");
    if (!auth) throw new HttpError(401, "Faça login para continuar");
    return c.json({ accounts: await listAccountsForAdmin(db, auth) });
  });

  app.post("/api/admin/accounts/:id", async (c) => {
    const auth = c.get("auth");
    if (!auth) throw new HttpError(401, "Faça login para continuar");
    const body = await readBody(c);
    const account = await setAccountAccess(db, auth, c.req.param("id"), String(body.action || ""));
    return c.json({ account });
  });

  app.post("/api/webhooks/hotmart", async (c) => {
    const secret = options.hotmartHottok || "";
    if (!secret) return c.json({ error: "Webhook não configurado" }, 503);
    const provided = c.req.header("x-hotmart-hottok") || "";
    if (!safeEqual(provided, secret)) return c.json({ error: "Token inválido" }, 401);
    const body = await c.req.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) return c.json({ error: "JSON inválido" }, 400);
    return c.json(await applyHotmartEvent(db, body as Record<string, any>, options.hotmartProductId || ""));
  });

  app.get("/api/properties", async (c) => {
    const auth = guard(c);
    return c.json(await listProperties(db, auth, { origin: c.req.query("origin"), q: c.req.query("q") }));
  });

  app.post("/api/properties/import", async (c) => {
    const auth = guard(c);
    const body = await readBody(c);
    const origin = body.origin === "caixa" ? "caixa" : "planilha";
    return c.json(await importProperties(db, auth, body.rows, origin));
  });

  app.post("/api/properties/reorder", async (c) => {
    const auth = guard(c);
    const body = await readBody(c);
    await reorderProperties(db, auth, body.ids);
    return c.json({ ok: true });
  });

  app.post("/api/properties", async (c) => {
    const auth = guard(c);
    const property = await createProperty(db, auth, draftFromBody(await readBody(c)));
    return c.json({ property }, 201);
  });

  app.patch("/api/properties/:id", async (c) => {
    const auth = guard(c);
    const property = await updateProperty(db, auth, c.req.param("id"), await readBody(c));
    return c.json({ property });
  });

  app.delete("/api/properties/:id", async (c) => {
    const auth = guard(c);
    await deleteProperty(db, auth, c.req.param("id"));
    return c.json({ ok: true });
  });

  app.get("/api/properties/:id/foto", async (c) => {
    const auth = guard(c);
    const photo = await readPropertyPhoto(db, auth.account.id, c.req.param("id"));
    if (!photo) return c.json({ error: "Sem foto" }, 404);
    const body = photo.bytes.buffer.slice(photo.bytes.byteOffset, photo.bytes.byteOffset + photo.bytes.byteLength) as ArrayBuffer;
    return c.body(body, 200, { "Content-Type": photo.mime });
  });

  app.post("/api/properties/:id/foto", async (c) => {
    const auth = guard(c);
    const body = await readBody(c);
    await savePropertyPhoto(db, auth, c.req.param("id"), String(body.dataBase64 || ""), String(body.mime || ""));
    return c.json({ ok: true });
  });

  app.delete("/api/properties/:id/foto", async (c) => {
    const auth = guard(c);
    await deletePropertyPhoto(db, auth, c.req.param("id"));
    return c.json({ ok: true });
  });

  app.post("/api/properties/:id/reactions", async (c) => {
    const auth = guard(c);
    const body = await readBody(c);
    const kind = body.kind === "dislike" ? "dislike" : body.kind === "like" ? "like" : "";
    if (!kind) throw new HttpError(400, "Reação inválida");
    return c.json(await setReaction(db, auth, c.req.param("id"), kind, typeof body.clientId === "string" ? body.clientId : undefined));
  });

  app.delete("/api/properties/:id/reactions", async (c) => {
    const auth = guard(c);
    await clearReaction(db, auth, c.req.param("id"), c.req.query("clientId"));
    return c.json({ ok: true });
  });

  app.get("/api/clients", async (c) => c.json({ clients: await listClients(db, guard(c)) }));

  app.post("/api/clients", async (c) => {
    const client = await createClient(db, guard(c), await readBody(c));
    return c.json({ client }, 201);
  });

  app.patch("/api/clients/:id", async (c) => {
    const client = await updateClient(db, guard(c), c.req.param("id"), await readBody(c));
    return c.json({ client });
  });

  app.delete("/api/clients/:id", async (c) => {
    await deleteClient(db, guard(c), c.req.param("id"));
    return c.json({ ok: true });
  });

  app.get("/api/alerts", async (c) => c.json(await listAlerts(db, guard(c))));
  app.post("/api/alerts/read-all", async (c) => {
    await markAllAlertsRead(db, guard(c));
    return c.json({ ok: true });
  });
  app.post("/api/alerts/:id/read", async (c) => {
    await markAlertRead(db, guard(c), c.req.param("id"));
    return c.json({ ok: true });
  });

  app.get("/api/savings", async (c) => c.json(await getSavings(db, guard(c))));
  app.post("/api/savings/deposit", async (c) => {
    const body = await readBody(c);
    return c.json(await depositSavings(db, guard(c), Number(body.amountCentavos)));
  });
  app.put("/api/savings/goals", async (c) => {
    const body = await readBody(c);
    return c.json(await setSavingsGoal(db, guard(c), String(body.propertyId || ""), String(body.targetDate || "")));
  });

  return app;
}

export function optionsFromEnv(env: object, overrides: Partial<AppOptions> = {}): AppOptions {
  const source = env as Record<string, string | undefined>;
  return {
    seedDemo: source.SEED_DEMO === "true",
    hotmartHottok: source.HOTMART_HOTTOK || "",
    hotmartCheckoutUrl: source.HOTMART_CHECKOUT_URL || "",
    hotmartProductId: source.HOTMART_PRODUCT_ID || "",
    adminEmails: source.ADMIN_EMAILS || "",
    whatsappNumber: source.WHATSAPP_ACCESS_NUMBER || "",
    ...overrides,
  };
}
