import { hasAccess } from "../shared/access";
import { clip, isEmail, normalizeEmail, parseStringList, safeHttpUrl } from "../shared/format";
import { decideHotmartEvent, hotmartEmail, hotmartSubscriberCode } from "../shared/hotmart";
import { mapImportedRow } from "../shared/import";
import { PLAN } from "../shared/plans";
import { emptyPrefs, fitsClient } from "../shared/ranking";
import type {
  AlertRecord,
  LeadRecord,
  MatchRecord,
  MeResponse,
  Prefs,
  Property,
  PropertyDraft,
  PropertyOrigin,
  PublicAccount,
  PublicUser,
  ReactionKind,
  ReactionRecord,
  SavingsState,
  SubscriptionStatus,
} from "../shared/types";
import { dummyPasswordHash, hashPassword, sha256Hex, verifyPassword, randomToken } from "./crypto";
import type { SqlDb } from "./db";
import { HttpError } from "./http-error";

export interface AuthContext {
  user: PublicUser;
  account: PublicAccount;
  isAdmin: boolean;
}

type Row = Record<string, any>;

const SESSION_MS = 30 * 24 * 60 * 60 * 1000;

function uid(): string {
  return crypto.randomUUID();
}

function nowIso(): string {
  return new Date().toISOString();
}

function positiveInt(value: unknown): number | null {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return null;
  return Math.round(number);
}

function positiveFloat(value: unknown): number | null {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return null;
  return number;
}

function clampInt(value: unknown, max: number): number {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return 0;
  return Math.min(max, Math.round(number));
}

function prefsFromRow(row: Row): Prefs {
  return {
    priceMaxCentavos: row.pref_price_max_centavos ?? null,
    m2: row.pref_m2 ?? null,
    quartos: row.pref_quartos ?? null,
    banheiros: row.pref_banheiros ?? null,
    vagas: row.pref_vagas ?? null,
    distanciaKm: row.pref_distancia_km ?? null,
    bairros: parseStringList(row.pref_bairros),
    cidades: parseStringList(row.pref_cidades),
  };
}

function publicUser(row: Row): PublicUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role === "owner" ? "owner" : "client",
    prefs: prefsFromRow(row),
  };
}

function publicAccount(row: Row): PublicAccount {
  const status = (row.subscription_status || "trial") as SubscriptionStatus;
  return {
    id: row.id,
    name: row.name,
    plan: row.plan || PLAN.id,
    status,
    trialEndsAt: row.trial_ends_at ?? null,
    access: hasAccess(status, row.trial_ends_at ?? null),
    checkoutUrl: "",
  };
}

function toProperty(row: Row, hideNotes: boolean): Property {
  return {
    id: row.id,
    origin: row.origin,
    nome: row.nome,
    tipo: row.tipo || "",
    valorCentavos: Number(row.valor_centavos) || 0,
    m2: Number(row.m2) || 0,
    quartos: Number(row.quartos) || 0,
    banheiros: Number(row.banheiros) || 0,
    vagas: Number(row.vagas) || 0,
    distanciaKm: row.distancia_km == null ? null : Number(row.distancia_km),
    localizacao: row.localizacao || "",
    bairro: row.bairro || "",
    cidade: row.cidade || "",
    uf: row.uf || "",
    link: row.link || "",
    imagem: row.imagem || "",
    temFoto: Number(row.tem_foto) === 1,
    descricao: row.descricao || "",
    modalidade: row.modalidade || "",
    edital: row.edital || "",
    matricula: row.matricula || "",
    aceitaFinanciamento: Number(row.aceita_financiamento) === 1,
    dataLeilao: row.data_leilao || "",
    destaque: Number(row.destaque) === 1,
    prioridade: Number(row.prioridade) || 0,
    tags: parseStringList(row.tags),
    notas: hideNotes ? "" : row.notas || "",
    createdAt: row.created_at,
  };
}

function requireOwner(auth: AuthContext) {
  if (auth.user.role !== "owner") throw new HttpError(403, "Só quem administra a carteira pode fazer isso");
}

async function ownerOf(db: SqlDb, accountId: string): Promise<Row | undefined> {
  return db.get<Row>(`SELECT * FROM users WHERE account_id = ? AND role = 'owner' LIMIT 1`, [accountId]);
}

function normalizeDraft(draft: PropertyDraft): PropertyDraft {
  return {
    ...draft,
    nome: clip(draft.nome, 180),
    tipo: clip(draft.tipo, 40),
    valorCentavos: clampInt(draft.valorCentavos, 100_000_000_000),
    m2: clampInt(draft.m2, 100_000),
    quartos: clampInt(draft.quartos, 40),
    banheiros: clampInt(draft.banheiros, 40),
    vagas: clampInt(draft.vagas, 40),
    distanciaKm: draft.distanciaKm && draft.distanciaKm > 0 ? Math.min(draft.distanciaKm, 5000) : null,
    localizacao: clip(draft.localizacao, 300),
    bairro: clip(draft.bairro, 120),
    cidade: clip(draft.cidade, 120),
    uf: clip(draft.uf, 2).toUpperCase(),
    link: safeHttpUrl(draft.link),
    imagem: safeHttpUrl(draft.imagem),
    descricao: clip(draft.descricao, 2000),
    modalidade: clip(draft.modalidade, 120),
    edital: clip(draft.edital, 80),
    matricula: clip(draft.matricula, 80),
    dataLeilao: clip(draft.dataLeilao, 40),
    tags: parseStringList(draft.tags),
    notas: clip(draft.notas, 2000),
    destaque: Boolean(draft.destaque),
    aceitaFinanciamento: Boolean(draft.aceitaFinanciamento),
  };
}

export function draftFromBody(body: Record<string, unknown>, origin: PropertyOrigin = "manual"): PropertyDraft {
  return normalizeDraft({
    origin,
    nome: clip(body.nome, 180),
    tipo: clip(body.tipo, 40),
    valorCentavos: Number(body.valorCentavos) || 0,
    m2: Number(body.m2) || 0,
    quartos: Number(body.quartos) || 0,
    banheiros: Number(body.banheiros) || 0,
    vagas: Number(body.vagas) || 0,
    distanciaKm: positiveFloat(body.distanciaKm),
    localizacao: clip(body.localizacao, 300),
    bairro: clip(body.bairro, 120),
    cidade: clip(body.cidade, 120),
    uf: clip(body.uf, 2),
    link: clip(body.link, 500),
    imagem: clip(body.imagem, 2000),
    descricao: clip(body.descricao, 2000),
    modalidade: clip(body.modalidade, 120),
    edital: clip(body.edital, 80),
    matricula: clip(body.matricula, 80),
    aceitaFinanciamento: Boolean(body.aceitaFinanciamento),
    dataLeilao: clip(body.dataLeilao, 40),
    destaque: Boolean(body.destaque),
    tags: parseStringList(body.tags),
    notas: clip(body.notas, 2000),
  });
}

async function insertProperty(db: SqlDb, accountId: string, draft: PropertyDraft): Promise<Property> {
  const id = uid();
  const createdAt = nowIso();
  await db.run(
    `INSERT INTO properties (
      id, account_id, origin, nome, tipo, valor_centavos, m2, quartos, banheiros, vagas, distancia_km,
      localizacao, bairro, cidade, uf, link, imagem, descricao, modalidade, edital, matricula,
      aceita_financiamento, data_leilao, destaque, prioridade, tags, notas, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
    [
      id, accountId, draft.origin, draft.nome, draft.tipo, draft.valorCentavos, draft.m2, draft.quartos,
      draft.banheiros, draft.vagas, draft.distanciaKm, draft.localizacao, draft.bairro, draft.cidade, draft.uf,
      draft.link, draft.imagem, draft.descricao, draft.modalidade, draft.edital, draft.matricula,
      draft.aceitaFinanciamento ? 1 : 0, draft.dataLeilao, draft.destaque ? 1 : 0,
      JSON.stringify(draft.tags), draft.notas, createdAt,
    ],
  );
  return {
    id,
    ...draft,
    temFoto: false,
    prioridade: 0,
    createdAt,
  };
}

async function findDuplicate(db: SqlDb, accountId: string, draft: PropertyDraft): Promise<string | undefined> {
  const row = await db.get<{ id: string }>(
    `SELECT id FROM properties WHERE account_id = ? AND (
      (? <> '' AND lower(coalesce(link, '')) = lower(?))
      OR (? <> '' AND lower(coalesce(matricula, '')) = lower(?))
      OR (lower(nome) = lower(?) AND lower(coalesce(localizacao, '')) = lower(?) AND valor_centavos = ?)
    ) LIMIT 1`,
    [accountId, draft.link, draft.link, draft.matricula, draft.matricula, draft.nome, draft.localizacao || "", draft.valorCentavos],
  );
  return row?.id;
}

async function insertAlertIfNew(db: SqlDb, accountId: string, userId: string, propertyId: string | null, message: string) {
  const existing = await db.get(
    `SELECT id FROM alerts WHERE user_id = ? AND ifnull(property_id, '') = ifnull(?, '') AND message = ?`,
    [userId, propertyId, message],
  );
  if (existing) return;
  await db.run(
    `INSERT INTO alerts (id, account_id, user_id, property_id, message, read_at, created_at) VALUES (?, ?, ?, ?, ?, NULL, ?)`,
    [uid(), accountId, userId, propertyId, message, nowIso()],
  );
}

async function notifyFit(db: SqlDb, accountId: string, property: Property) {
  const clients = await db.all<Row>(`SELECT * FROM users WHERE account_id = ? AND role = 'client'`, [accountId]);
  const owner = await ownerOf(db, accountId);
  for (const client of clients) {
    if (!fitsClient(property, prefsFromRow(client))) continue;
    await insertAlertIfNew(db, accountId, client.id, property.id, `Seu perfil: ${property.nome} encaixa nos critérios.`);
    if (owner) await insertAlertIfNew(db, accountId, owner.id, property.id, `Perfil de ${client.name}: ${property.nome} encaixa nos critérios.`);
  }
}

async function syncMatchForClient(db: SqlDb, accountId: string, clientId: string, propertyId: string): Promise<boolean> {
  const property = await db.get<Row>(`SELECT nome, destaque FROM properties WHERE id = ? AND account_id = ?`, [propertyId, accountId]);
  if (!property) return false;
  const reaction = await db.get<{ kind: string }>(`SELECT kind FROM reactions WHERE user_id = ? AND property_id = ?`, [clientId, propertyId]);
  const matched = reaction?.kind === "like" && Number(property.destaque) === 1;
  if (!matched) {
    await db.run(`DELETE FROM matches WHERE client_id = ? AND property_id = ?`, [clientId, propertyId]);
    return false;
  }
  await db.run(
    `INSERT INTO matches (id, account_id, client_id, property_id, created_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(client_id, property_id) DO NOTHING`,
    [uid(), accountId, clientId, propertyId, nowIso()],
  );
  const client = await db.get<Row>(`SELECT name FROM users WHERE id = ?`, [clientId]);
  const clientName = client?.name || "Cliente";
  await insertAlertIfNew(db, accountId, clientId, propertyId, `Match: você curtiu ${property.nome}, que está em destaque.`);
  const owner = await ownerOf(db, accountId);
  if (owner) await insertAlertIfNew(db, accountId, owner.id, propertyId, `Match: ${clientName} curtiu ${property.nome}, que está em destaque.`);
  return true;
}

async function createSession(db: SqlDb, userId: string): Promise<string> {
  const token = randomToken();
  await db.run(
    `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)`,
    [uid(), userId, await sha256Hex(token), new Date(Date.now() + SESSION_MS).toISOString(), nowIso()],
  );
  return token;
}

export async function authenticate(db: SqlDb, token: string, adminEmails: string[]): Promise<AuthContext | null> {
  if (!token) return null;
  const session = await db.get<Row>(`SELECT * FROM sessions WHERE token_hash = ?`, [await sha256Hex(token)]);
  if (!session) return null;
  if (new Date(session.expires_at).getTime() <= Date.now()) {
    await db.run(`DELETE FROM sessions WHERE id = ?`, [session.id]);
    return null;
  }
  const user = await db.get<Row>(`SELECT * FROM users WHERE id = ?`, [session.user_id]);
  const account = user ? await db.get<Row>(`SELECT * FROM accounts WHERE id = ?`, [user.account_id]) : undefined;
  if (!user || !account) return null;
  return {
    user: publicUser(user),
    account: publicAccount(account),
    isAdmin: adminEmails.includes(String(user.email).toLowerCase()),
  };
}

export async function deleteSession(db: SqlDb, token: string): Promise<void> {
  if (!token) return;
  await db.run(`DELETE FROM sessions WHERE token_hash = ?`, [await sha256Hex(token)]);
}

async function insertUser(db: SqlDb, row: {
  id: string;
  accountId: string;
  email: string;
  name: string;
  password: string;
  role: "owner" | "client";
  prefs?: Partial<Prefs>;
}) {
  const prefs = { ...emptyPrefs(), ...(row.prefs || {}) };
  try {
    await db.run(
      `INSERT INTO users (
        id, account_id, email, name, password_hash, role,
        pref_price_max_centavos, pref_m2, pref_quartos, pref_banheiros, pref_vagas, pref_distancia_km,
        pref_bairros, pref_cidades, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        row.id, row.accountId, row.email, row.name, await hashPassword(row.password), row.role,
        positiveInt(prefs.priceMaxCentavos), positiveInt(prefs.m2), positiveInt(prefs.quartos),
        positiveInt(prefs.banheiros), positiveInt(prefs.vagas), positiveFloat(prefs.distanciaKm),
        JSON.stringify(parseStringList(prefs.bairros)), JSON.stringify(parseStringList(prefs.cidades)), nowIso(),
      ],
    );
  } catch (error) {
    if (String(error).includes("UNIQUE")) throw new HttpError(409, "Já existe uma conta com este e-mail");
    throw error;
  }
}

export async function registerOwner(db: SqlDb, input: Record<string, unknown>, adminEmails: string[]): Promise<AuthContext & { token: string }> {
  const email = normalizeEmail(input.email);
  const name = clip(input.name, 120);
  const password = String(input.password ?? "");
  const accountName = clip(input.accountName, 120) || name;
  if (!isEmail(email)) throw new HttpError(400, "E-mail inválido");
  if (name.length < 2) throw new HttpError(400, "Informe seu nome");
  if (password.length < 8 || password.length > 200) throw new HttpError(400, "A senha precisa ter entre 8 e 200 caracteres");
  const existing = await db.get(`SELECT id FROM users WHERE email = ?`, [email]);
  if (existing) throw new HttpError(409, "Já existe uma conta com este e-mail");

  const paid = await db.get<Row>(`SELECT * FROM pending_subscriptions WHERE email = ?`, [email]);
  let status: SubscriptionStatus = adminEmails.includes(email) ? "active" : "pending";
  let trialEndsAt: string | null = null;
  let subscriber: string | null = null;
  if (paid?.status === "active" || paid?.status === "past_due" || paid?.status === "canceled") {
    status = paid.status;
    subscriber = paid.subscriber_code || null;
    await db.run(`DELETE FROM pending_subscriptions WHERE email = ?`, [email]);
  }

  const accountId = uid();
  const userId = uid();
  await db.run(
    `INSERT INTO accounts (id, name, plan, subscription_status, trial_ends_at, hotmart_subscriber_code, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [accountId, accountName, PLAN.id, status, trialEndsAt, subscriber, nowIso()],
  );
  await insertUser(db, { id: userId, accountId, email, name, password, role: "owner" });
  const token = await createSession(db, userId);
  const auth = await authenticate(db, token, adminEmails);
  if (!auth) throw new HttpError(500, "Não foi possível abrir a sessão");
  return { ...auth, token };
}

export interface AdminAccountRow {
  id: string;
  accountName: string;
  ownerName: string;
  email: string;
  status: SubscriptionStatus;
  trialEndsAt: string | null;
  createdAt: string;
  access: boolean;
}

export async function listAccountsForAdmin(db: SqlDb, auth: AuthContext): Promise<AdminAccountRow[]> {
  if (!auth.isAdmin) throw new HttpError(403, "Sem acesso a estes cadastros");
  const rows = await db.all<Row>(
    `SELECT a.id, a.name AS account_name, a.subscription_status, a.trial_ends_at, a.created_at, u.name AS owner_name, u.email
     FROM accounts a
     JOIN users u ON u.account_id = a.id AND u.role = 'owner'
     ORDER BY CASE a.subscription_status WHEN 'pending' THEN 0 WHEN 'blocked' THEN 1 ELSE 2 END, a.created_at DESC`,
  );
  return rows.map((row) => ({
    id: row.id,
    accountName: row.account_name,
    ownerName: row.owner_name,
    email: row.email,
    status: row.subscription_status,
    trialEndsAt: row.trial_ends_at ?? null,
    createdAt: row.created_at,
    access: hasAccess(row.subscription_status, row.trial_ends_at ?? null),
  }));
}

export async function setAccountAccess(db: SqlDb, auth: AuthContext, accountId: string, action: string): Promise<AdminAccountRow> {
  if (!auth.isAdmin) throw new HttpError(403, "Sem acesso a estes cadastros");
  const current = await db.get<Row>(`SELECT id FROM accounts WHERE id = ?`, [accountId]);
  if (!current) throw new HttpError(404, "Cadastro não encontrado");
  if (action === "trial") {
    const ends = new Date(Date.now() + PLAN.trialDays * 864e5).toISOString();
    await db.run(`UPDATE accounts SET subscription_status = 'trial', trial_ends_at = ? WHERE id = ?`, [ends, accountId]);
  } else if (action === "active") {
    await db.run(`UPDATE accounts SET subscription_status = 'active' WHERE id = ?`, [accountId]);
  } else if (action === "block") {
    if (accountId === auth.account.id) throw new HttpError(400, "Você não pode bloquear a própria conta");
    await db.run(`UPDATE accounts SET subscription_status = 'blocked', trial_ends_at = NULL WHERE id = ?`, [accountId]);
  } else {
    throw new HttpError(400, "Ação inválida");
  }
  const rows = await listAccountsForAdmin(db, auth);
  const updated = rows.find((row) => row.id === accountId);
  if (!updated) throw new HttpError(404, "Cadastro não encontrado");
  return updated;
}

export async function login(db: SqlDb, input: Record<string, unknown>, adminEmails: string[]): Promise<AuthContext & { token: string }> {
  const email = normalizeEmail(input.email);
  const password = String(input.password ?? "");
  const row = await db.get<Row>(`SELECT * FROM users WHERE email = ?`, [email]);
  const hash = row?.password_hash || (await dummyPasswordHash());
  const valid = await verifyPassword(password, hash);
  if (!row || !valid) throw new HttpError(401, "E-mail ou senha inválidos");
  const token = await createSession(db, row.id);
  const auth = await authenticate(db, token, adminEmails);
  if (!auth) throw new HttpError(500, "Não foi possível abrir a sessão");
  return { ...auth, token };
}

export async function listClients(db: SqlDb, auth: AuthContext): Promise<PublicUser[]> {
  requireOwner(auth);
  const rows = await db.all<Row>(`SELECT * FROM users WHERE account_id = ? AND role = 'client' ORDER BY name COLLATE NOCASE`, [auth.account.id]);
  return rows.map(publicUser);
}

export async function createClient(db: SqlDb, auth: AuthContext, input: Record<string, unknown>): Promise<PublicUser> {
  requireOwner(auth);
  const email = normalizeEmail(input.email);
  const name = clip(input.name, 120);
  const password = String(input.password ?? "");
  if (!isEmail(email)) throw new HttpError(400, "E-mail inválido");
  if (name.length < 2) throw new HttpError(400, "Informe o nome do cliente");
  if (password.length < 8 || password.length > 200) throw new HttpError(400, "A senha do cliente precisa ter entre 8 e 200 caracteres");
  const id = uid();
  const prefs = (input.prefs && typeof input.prefs === "object" ? input.prefs : {}) as Partial<Prefs>;
  await insertUser(db, { id, accountId: auth.account.id, email, name, password, role: "client", prefs });
  const row = await db.get<Row>(`SELECT * FROM users WHERE id = ?`, [id]);
  return publicUser(row as Row);
}

export async function updateClient(db: SqlDb, auth: AuthContext, clientId: string, input: Record<string, unknown>): Promise<PublicUser> {
  const target = await db.get<Row>(`SELECT * FROM users WHERE id = ? AND account_id = ?`, [clientId, auth.account.id]);
  if (!target) throw new HttpError(404, "Pessoa não encontrada");
  const self = target.id === auth.user.id;
  if (auth.user.role === "client" && !self) throw new HttpError(403, "Você só edita o próprio perfil");
  if (target.role === "owner" && !self) throw new HttpError(403, "Esse perfil não pode ser editado aqui");
  const name = input.name != null ? clip(input.name, 120) : target.name;
  if (name.length < 2) throw new HttpError(400, "Informe o nome");
  const current = prefsFromRow(target);
  const incoming = (input.prefs && typeof input.prefs === "object" ? input.prefs : current) as Prefs;
  const prefs = { ...emptyPrefs(), ...incoming };
  await db.run(
    `UPDATE users SET name = ?, pref_price_max_centavos = ?, pref_m2 = ?, pref_quartos = ?, pref_banheiros = ?, pref_vagas = ?, pref_distancia_km = ?, pref_bairros = ?, pref_cidades = ? WHERE id = ?`,
    [
      name, positiveInt(prefs.priceMaxCentavos), positiveInt(prefs.m2), positiveInt(prefs.quartos),
      positiveInt(prefs.banheiros), positiveInt(prefs.vagas), positiveFloat(prefs.distanciaKm),
      JSON.stringify(parseStringList(prefs.bairros)), JSON.stringify(parseStringList(prefs.cidades)), clientId,
    ],
  );
  if (auth.user.role === "owner" && input.password) {
    const password = String(input.password);
    if (password.length < 8 || password.length > 200) throw new HttpError(400, "A senha precisa ter entre 8 e 200 caracteres");
    await db.run(`UPDATE users SET password_hash = ? WHERE id = ?`, [await hashPassword(password), clientId]);
  }
  const row = await db.get<Row>(`SELECT * FROM users WHERE id = ?`, [clientId]);
  return publicUser(row as Row);
}

export async function deleteClient(db: SqlDb, auth: AuthContext, clientId: string): Promise<void> {
  requireOwner(auth);
  const target = await db.get<Row>(`SELECT * FROM users WHERE id = ? AND account_id = ? AND role = 'client'`, [clientId, auth.account.id]);
  if (!target) throw new HttpError(404, "Cliente não encontrado");
  await db.run(`DELETE FROM sessions WHERE user_id = ?`, [clientId]);
  await db.run(`DELETE FROM reactions WHERE user_id = ?`, [clientId]);
  await db.run(`DELETE FROM matches WHERE client_id = ?`, [clientId]);
  await db.run(`DELETE FROM alerts WHERE user_id = ?`, [clientId]);
  await db.run(`DELETE FROM savings_goals WHERE user_id = ?`, [clientId]);
  await db.run(`DELETE FROM savings WHERE user_id = ?`, [clientId]);
  await db.run(`DELETE FROM users WHERE id = ?`, [clientId]);
}

export async function listProperties(db: SqlDb, auth: AuthContext, filters: { origin?: string; q?: string } = {}) {
  const params: unknown[] = [auth.account.id];
  let sql = `SELECT * FROM properties WHERE account_id = ?`;
  if (filters.origin === "manual" || filters.origin === "planilha" || filters.origin === "caixa") {
    sql += ` AND origin = ?`;
    params.push(filters.origin);
  }
  const q = clip(filters.q, 80).replace(/[%_]/g, "").toLowerCase();
  if (q) {
    sql += ` AND (lower(nome) LIKE ? OR lower(coalesce(bairro, '')) LIKE ? OR lower(coalesce(cidade, '')) LIKE ? OR lower(coalesce(localizacao, '')) LIKE ? OR lower(coalesce(modalidade, '')) LIKE ?)`;
    const like = `%${q}%`;
    params.push(like, like, like, like, like);
  }
  sql += ` ORDER BY CASE WHEN prioridade = 0 THEN 1 ELSE 0 END, prioridade ASC, created_at DESC`;
  const rows = await db.all<Row>(sql, params);
  const hideNotes = auth.user.role !== "owner";
  const properties = rows.map((row) => toProperty(row, hideNotes));
  const reactions = auth.user.role === "owner"
    ? await db.all<Row>(`SELECT user_id, property_id, kind FROM reactions WHERE account_id = ?`, [auth.account.id])
    : await db.all<Row>(`SELECT user_id, property_id, kind FROM reactions WHERE user_id = ?`, [auth.user.id]);
  const matches = auth.user.role === "owner"
    ? await db.all<Row>(`SELECT client_id, property_id, created_at FROM matches WHERE account_id = ?`, [auth.account.id])
    : await db.all<Row>(`SELECT client_id, property_id, created_at FROM matches WHERE client_id = ?`, [auth.user.id]);
  return {
    properties,
    reactions: reactions.map((row) => ({ userId: row.user_id, propertyId: row.property_id, kind: row.kind })) as ReactionRecord[],
    matches: matches.map((row) => ({ clientId: row.client_id, propertyId: row.property_id, createdAt: row.created_at })) as MatchRecord[],
  };
}

export async function createProperty(db: SqlDb, auth: AuthContext, draft: PropertyDraft, options?: { skipIfDuplicate?: boolean }): Promise<Property | null> {
  requireOwner(auth);
  const normalized = normalizeDraft(draft);
  if (normalized.nome.length < 2) throw new HttpError(400, "Informe o nome do imóvel");
  if (await findDuplicate(db, auth.account.id, normalized)) {
    if (options?.skipIfDuplicate) return null;
    throw new HttpError(409, "Este imóvel já está na carteira");
  }
  const property = await insertProperty(db, auth.account.id, normalized);
  await notifyFit(db, auth.account.id, property);
  return property;
}

export async function updateProperty(db: SqlDb, auth: AuthContext, propertyId: string, input: Record<string, unknown>): Promise<Property> {
  requireOwner(auth);
  const currentRow = await db.get<Row>(`SELECT * FROM properties WHERE id = ? AND account_id = ?`, [propertyId, auth.account.id]);
  if (!currentRow) throw new HttpError(404, "Imóvel não encontrado");
  const current = toProperty(currentRow, false);
  const merged = normalizeDraft({
    ...current,
    nome: input.nome != null ? clip(input.nome, 180) : current.nome,
    tipo: input.tipo != null ? clip(input.tipo, 40) : current.tipo,
    valorCentavos: input.valorCentavos != null ? Number(input.valorCentavos) : current.valorCentavos,
    m2: input.m2 != null ? Number(input.m2) : current.m2,
    quartos: input.quartos != null ? Number(input.quartos) : current.quartos,
    banheiros: input.banheiros != null ? Number(input.banheiros) : current.banheiros,
    vagas: input.vagas != null ? Number(input.vagas) : current.vagas,
    distanciaKm: input.distanciaKm !== undefined ? positiveFloat(input.distanciaKm) : current.distanciaKm,
    localizacao: input.localizacao != null ? clip(input.localizacao, 300) : current.localizacao,
    bairro: input.bairro != null ? clip(input.bairro, 120) : current.bairro,
    cidade: input.cidade != null ? clip(input.cidade, 120) : current.cidade,
    uf: input.uf != null ? clip(input.uf, 2) : current.uf,
    link: input.link != null ? String(input.link) : current.link,
    imagem: input.imagem != null ? String(input.imagem) : current.imagem,
    descricao: input.descricao != null ? clip(input.descricao, 2000) : current.descricao,
    modalidade: input.modalidade != null ? clip(input.modalidade, 120) : current.modalidade,
    edital: input.edital != null ? clip(input.edital, 80) : current.edital,
    matricula: input.matricula != null ? clip(input.matricula, 80) : current.matricula,
    aceitaFinanciamento: input.aceitaFinanciamento != null ? Boolean(input.aceitaFinanciamento) : current.aceitaFinanciamento,
    dataLeilao: input.dataLeilao != null ? clip(input.dataLeilao, 40) : current.dataLeilao,
    destaque: input.destaque != null ? Boolean(input.destaque) : current.destaque,
    tags: input.tags != null ? parseStringList(input.tags) : current.tags,
    notas: input.notas != null ? clip(input.notas, 2000) : current.notas,
  });
  if (merged.nome.length < 2) throw new HttpError(400, "Informe o nome do imóvel");
  await db.run(
    `UPDATE properties SET nome = ?, tipo = ?, valor_centavos = ?, m2 = ?, quartos = ?, banheiros = ?, vagas = ?, distancia_km = ?,
      localizacao = ?, bairro = ?, cidade = ?, uf = ?, link = ?, imagem = ?, descricao = ?, modalidade = ?, edital = ?, matricula = ?,
      aceita_financiamento = ?, data_leilao = ?, destaque = ?, tags = ?, notas = ? WHERE id = ? AND account_id = ?`,
    [
      merged.nome, merged.tipo, merged.valorCentavos, merged.m2, merged.quartos, merged.banheiros, merged.vagas, merged.distanciaKm,
      merged.localizacao, merged.bairro, merged.cidade, merged.uf, merged.link, merged.imagem, merged.descricao, merged.modalidade,
      merged.edital, merged.matricula, merged.aceitaFinanciamento ? 1 : 0, merged.dataLeilao, merged.destaque ? 1 : 0,
      JSON.stringify(merged.tags), merged.notas, propertyId, auth.account.id,
    ],
  );
  const property = { ...merged, id: propertyId, temFoto: current.temFoto, prioridade: current.prioridade, createdAt: current.createdAt };
  if (merged.destaque !== current.destaque) {
    const likes = await db.all<{ user_id: string }>(
      `SELECT user_id FROM reactions WHERE property_id = ? AND kind = 'like' AND account_id = ?`,
      [propertyId, auth.account.id],
    );
    for (const like of likes) await syncMatchForClient(db, auth.account.id, like.user_id, propertyId);
  }
  await notifyFit(db, auth.account.id, property);
  return property;
}

export async function deleteProperty(db: SqlDb, auth: AuthContext, propertyId: string): Promise<void> {
  requireOwner(auth);
  const row = await db.get(`SELECT id FROM properties WHERE id = ? AND account_id = ?`, [propertyId, auth.account.id]);
  if (!row) throw new HttpError(404, "Imóvel não encontrado");
  await db.run(`DELETE FROM reactions WHERE property_id = ?`, [propertyId]);
  await db.run(`DELETE FROM matches WHERE property_id = ?`, [propertyId]);
  await db.run(`DELETE FROM savings_goals WHERE property_id = ?`, [propertyId]);
  await db.run(`DELETE FROM alerts WHERE property_id = ?`, [propertyId]);
  await db.run(`DELETE FROM property_photo_chunks WHERE property_id = ? AND account_id = ?`, [propertyId, auth.account.id]);
  await db.run(`DELETE FROM properties WHERE id = ? AND account_id = ?`, [propertyId, auth.account.id]);
}

const PHOTO_CHUNK = 48_000;
const MAX_PHOTO_BYTES = 300 * 1024;

function decodePhoto(base64: string): Uint8Array {
  const cleaned = base64.replace(/\s/g, "");
  if (!cleaned || cleaned.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(cleaned)) {
    throw new HttpError(400, "Arquivo de foto inválido");
  }
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export async function savePropertyPhoto(db: SqlDb, auth: AuthContext, propertyId: string, base64: string, mime: string): Promise<void> {
  requireOwner(auth);
  if (!["image/jpeg", "image/png", "image/webp"].includes(mime)) {
    throw new HttpError(400, "Use uma foto JPG, PNG ou WebP");
  }
  const property = await db.get(`SELECT id FROM properties WHERE id = ? AND account_id = ?`, [propertyId, auth.account.id]);
  if (!property) throw new HttpError(404, "Imóvel não encontrado");
  const cleaned = String(base64 || "").replace(/\s/g, "");
  const bytes = decodePhoto(cleaned);
  if (bytes.length > MAX_PHOTO_BYTES) throw new HttpError(400, "A foto precisa ter no máximo 300 KB");
  await db.run(`DELETE FROM property_photo_chunks WHERE property_id = ? AND account_id = ?`, [propertyId, auth.account.id]);
  let seq = 0;
  for (let index = 0; index < cleaned.length; index += PHOTO_CHUNK) {
    await db.run(
      `INSERT INTO property_photo_chunks (property_id, account_id, seq, mime, data) VALUES (?, ?, ?, ?, ?)`,
      [propertyId, auth.account.id, seq, mime, cleaned.slice(index, index + PHOTO_CHUNK)],
    );
    seq += 1;
  }
  await db.run(`UPDATE properties SET tem_foto = 1 WHERE id = ? AND account_id = ?`, [propertyId, auth.account.id]);
}

export async function readPropertyPhoto(db: SqlDb, accountId: string, propertyId: string): Promise<{ mime: string; bytes: Uint8Array } | null> {
  const rows = await db.all<{ mime: string; data: string }>(
    `SELECT mime, data FROM property_photo_chunks WHERE property_id = ? AND account_id = ? ORDER BY seq`,
    [propertyId, accountId],
  );
  if (!rows.length) return null;
  const bytes = decodePhoto(rows.map((row) => row.data).join(""));
  return { mime: rows[0].mime || "image/jpeg", bytes };
}

export async function deletePropertyPhoto(db: SqlDb, auth: AuthContext, propertyId: string): Promise<void> {
  requireOwner(auth);
  const property = await db.get(`SELECT id FROM properties WHERE id = ? AND account_id = ?`, [propertyId, auth.account.id]);
  if (!property) throw new HttpError(404, "Imóvel não encontrado");
  await db.run(`DELETE FROM property_photo_chunks WHERE property_id = ? AND account_id = ?`, [propertyId, auth.account.id]);
  await db.run(`UPDATE properties SET tem_foto = 0 WHERE id = ? AND account_id = ?`, [propertyId, auth.account.id]);
}

export async function reorderProperties(db: SqlDb, auth: AuthContext, ids: unknown): Promise<void> {
  requireOwner(auth);
  if (!Array.isArray(ids)) throw new HttpError(400, "Envie a ordem dos imóveis");
  let priority = 1;
  for (const id of ids) {
    if (typeof id !== "string") continue;
    await db.run(`UPDATE properties SET prioridade = ? WHERE id = ? AND account_id = ?`, [priority, id, auth.account.id]);
    priority += 1;
  }
}

export async function importProperties(db: SqlDb, auth: AuthContext, rows: unknown, origin: "planilha" | "caixa") {
  requireOwner(auth);
  if (!Array.isArray(rows)) throw new HttpError(400, "Envie uma lista de linhas");
  if (rows.length > 2000) throw new HttpError(400, "Importe no máximo 2000 linhas por vez");
  let inserted = 0;
  let skipped = 0;
  for (const row of rows) {
    if (!row || typeof row !== "object" || Array.isArray(row)) {
      skipped += 1;
      continue;
    }
    const draft = mapImportedRow(row as Record<string, unknown>, origin);
    if (!draft) {
      skipped += 1;
      continue;
    }
    const created = await createProperty(db, auth, draft, { skipIfDuplicate: true });
    if (created) inserted += 1;
    else skipped += 1;
  }
  return { inserted, skipped };
}

async function resolveReactionTarget(db: SqlDb, auth: AuthContext, clientId?: string): Promise<Row> {
  const targetId = auth.user.role === "owner" && clientId ? clientId : auth.user.id;
  if (auth.user.role === "client" && clientId && clientId !== auth.user.id) {
    throw new HttpError(403, "Você só registra a própria opinião");
  }
  const target = await db.get<Row>(`SELECT * FROM users WHERE id = ? AND account_id = ?`, [targetId, auth.account.id]);
  if (!target) throw new HttpError(404, "Pessoa não encontrada");
  return target;
}

export async function setReaction(db: SqlDb, auth: AuthContext, propertyId: string, kind: ReactionKind, clientId?: string) {
  if (kind !== "like" && kind !== "dislike") throw new HttpError(400, "Reação inválida");
  const property = await db.get(`SELECT id FROM properties WHERE id = ? AND account_id = ?`, [propertyId, auth.account.id]);
  if (!property) throw new HttpError(404, "Imóvel não encontrado");
  const target = await resolveReactionTarget(db, auth, clientId);
  await db.run(
    `INSERT INTO reactions (id, account_id, user_id, property_id, kind, created_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, property_id) DO UPDATE SET kind = excluded.kind, created_at = excluded.created_at`,
    [uid(), auth.account.id, target.id, propertyId, kind, nowIso()],
  );
  const matched = target.role === "client" ? await syncMatchForClient(db, auth.account.id, target.id, propertyId) : false;
  return { userId: target.id, kind, matched };
}

export async function clearReaction(db: SqlDb, auth: AuthContext, propertyId: string, clientId?: string) {
  const target = await resolveReactionTarget(db, auth, clientId);
  await db.run(`DELETE FROM reactions WHERE user_id = ? AND property_id = ?`, [target.id, propertyId]);
  if (target.role === "client") await syncMatchForClient(db, auth.account.id, target.id, propertyId);
}

export async function listAlerts(db: SqlDb, auth: AuthContext): Promise<{ alerts: AlertRecord[]; unread: number }> {
  const rows = await db.all<Row>(`SELECT * FROM alerts WHERE user_id = ? ORDER BY created_at DESC LIMIT 200`, [auth.user.id]);
  const alerts: AlertRecord[] = rows.map((row) => ({
    id: row.id,
    propertyId: row.property_id ?? null,
    message: row.message,
    readAt: row.read_at ?? null,
    createdAt: row.created_at,
  }));
  return { alerts, unread: alerts.filter((alert) => !alert.readAt).length };
}

export async function markAlertRead(db: SqlDb, auth: AuthContext, alertId: string): Promise<void> {
  const row = await db.get(`SELECT id FROM alerts WHERE id = ? AND user_id = ?`, [alertId, auth.user.id]);
  if (!row) throw new HttpError(404, "Alerta não encontrado");
  await db.run(`UPDATE alerts SET read_at = ? WHERE id = ?`, [nowIso(), alertId]);
}

export async function markAllAlertsRead(db: SqlDb, auth: AuthContext): Promise<void> {
  await db.run(`UPDATE alerts SET read_at = ? WHERE user_id = ? AND read_at IS NULL`, [nowIso(), auth.user.id]);
}

export async function getSavings(db: SqlDb, auth: AuthContext): Promise<SavingsState> {
  const row = await db.get<{ total_centavos: number }>(`SELECT total_centavos FROM savings WHERE user_id = ?`, [auth.user.id]);
  const goals = await db.all<{ property_id: string; target_date: string }>(`SELECT property_id, target_date FROM savings_goals WHERE user_id = ?`, [auth.user.id]);
  return {
    totalCentavos: Number(row?.total_centavos) || 0,
    goals: goals.map((goal) => ({ propertyId: goal.property_id, targetDate: goal.target_date })),
  };
}

export async function depositSavings(db: SqlDb, auth: AuthContext, amountCentavos: number): Promise<SavingsState> {
  if (!Number.isFinite(amountCentavos) || amountCentavos <= 0 || amountCentavos > 1_000_000_000) {
    throw new HttpError(400, "Informe um valor para guardar");
  }
  await db.run(
    `INSERT INTO savings (user_id, account_id, total_centavos) VALUES (?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET total_centavos = savings.total_centavos + excluded.total_centavos`,
    [auth.user.id, auth.account.id, Math.round(amountCentavos)],
  );
  return getSavings(db, auth);
}

export async function setSavingsGoal(db: SqlDb, auth: AuthContext, propertyId: string, targetDate: string): Promise<SavingsState> {
  const property = await db.get(`SELECT id FROM properties WHERE id = ? AND account_id = ?`, [propertyId, auth.account.id]);
  if (!property) throw new HttpError(404, "Imóvel não encontrado");
  if (!targetDate) {
    await db.run(`DELETE FROM savings_goals WHERE user_id = ? AND property_id = ?`, [auth.user.id, propertyId]);
    return getSavings(db, auth);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) throw new HttpError(400, "Use uma data no formato AAAA-MM-DD");
  await db.run(
    `INSERT INTO savings_goals (id, user_id, property_id, target_date) VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id, property_id) DO UPDATE SET target_date = excluded.target_date`,
    [uid(), auth.user.id, propertyId, targetDate],
  );
  return getSavings(db, auth);
}

export async function createLead(db: SqlDb, input: Record<string, unknown>): Promise<{ ok: true }> {
  if (clip(input.website, 200)) return { ok: true };
  const name = clip(input.name, 120);
  const email = normalizeEmail(input.email);
  if (name.length < 2 || !isEmail(email)) throw new HttpError(400, "Informe nome e e-mail válidos");
  await db.run(
    `INSERT INTO leads (id, name, email, phone, message, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
    [uid(), name, email, clip(input.phone, 40), clip(input.message, 2000), nowIso()],
  );
  return { ok: true };
}

export async function listLeads(db: SqlDb): Promise<LeadRecord[]> {
  const rows = await db.all<Row>(`SELECT * FROM leads ORDER BY created_at DESC LIMIT 100`);
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone || "",
    message: row.message || "",
    createdAt: row.created_at,
  }));
}

export async function applyHotmartEvent(db: SqlDb, body: Record<string, any>, productId = ""): Promise<{ ok: true; result: "applied" | "pending" | "ignored" | "duplicate" }> {
  const data = body.data ?? body;
  const email = hotmartEmail(data);
  const decision = decideHotmartEvent(body.event || body.event_type, data, productId);
  const rawId = String(body.id || body.event_id || "");
  const id = rawId || (await sha256Hex(JSON.stringify({ event: body.event, email, transaction: data?.purchase?.transaction || "" }))).slice(0, 48);
  const existing = await db.get(`SELECT id FROM hotmart_events WHERE id = ?`, [id]);
  if (existing) return { ok: true, result: "duplicate" };
  try {
    await db.run(
      `INSERT INTO hotmart_events (id, event_name, email, payload, created_at) VALUES (?, ?, ?, ?, ?)`,
      [id.slice(0, 80), String(body.event || "unknown").slice(0, 80), email, JSON.stringify(body).slice(0, 20000), nowIso()],
    );
  } catch (error) {
    if (String(error).includes("UNIQUE")) return { ok: true, result: "duplicate" };
    throw error;
  }
  if (decision === "ignore" || !email) return { ok: true, result: "ignored" };
  const code = hotmartSubscriberCode(data);
  const owner = await db.get<{ account_id: string }>(`SELECT account_id FROM users WHERE email = ? AND role = 'owner'`, [email]);
  if (owner) {
    await db.run(
      `UPDATE accounts SET subscription_status = ?, hotmart_subscriber_code = COALESCE(?, hotmart_subscriber_code) WHERE id = ?`,
      [decision, code, owner.account_id],
    );
    return { ok: true, result: "applied" };
  }
  await db.run(
    `INSERT INTO pending_subscriptions (email, status, subscriber_code, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(email) DO UPDATE SET status = excluded.status, subscriber_code = excluded.subscriber_code, updated_at = excluded.updated_at`,
    [email, decision, code, nowIso()],
  );
  return { ok: true, result: "pending" };
}

export function toMe(auth: AuthContext, checkoutUrl: string): MeResponse {
  return {
    user: auth.user,
    account: { ...auth.account, checkoutUrl },
    isAdmin: auth.isAdmin,
  };
}
