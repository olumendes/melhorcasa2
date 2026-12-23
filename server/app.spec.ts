import { describe, expect, it } from "vitest";
import { createApp } from "./app";
import { DEMO } from "./demo";
import { openMemoryDatabase } from "./node-db";

async function jsonBody(response: Response) {
  const text = await response.text();
  return text ? JSON.parse(text) : {};
}

function app() {
  return createApp(openMemoryDatabase(), {
    hotmartHottok: "segredo-teste",
    hotmartCheckoutUrl: "https://pay.example/checkout",
    hotmartProductId: "55",
    adminEmails: "dono@example.com",
  });
}

async function register(api: ReturnType<typeof app>, name: string, email: string, password = "senha-segura", accountName = name) {
  return jsonBody(await api.request("/api/auth/register", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name, email, password, accountName }),
  }));
}

async function grant(api: ReturnType<typeof app>, adminToken: string, email: string, action = "trial") {
  const listed = await jsonBody(await api.request("/api/admin/accounts", { headers: { authorization: `Bearer ${adminToken}` } }));
  const account = listed.accounts.find((item: { email: string }) => item.email === email);
  expect(account).toBeTruthy();
  const response = await api.request(`/api/admin/accounts/${account.id}`, {
    method: "POST",
    headers: { authorization: `Bearer ${adminToken}`, "content-type": "application/json" },
    body: JSON.stringify({ action }),
  });
  expect(response.status).toBe(200);
  return jsonBody(response);
}

describe("API multi-tenant", () => {
  it("cadastra, isola carteiras e não devolve senha", async () => {
    const api = app();
    const created = await api.request("/api/auth/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Ana Correia", email: "ana@example.com", password: "senha-segura", accountName: "Ana Imóveis" }),
    });
    expect(created.status).toBe(201);
    const ana = await jsonBody(created);
    expect(created.headers.get("set-cookie")).toContain("HttpOnly");
    expect(JSON.stringify(ana)).not.toContain("pbkdf2");
    expect(ana.user.password).toBeUndefined();
    expect(ana.account.status).toBe("pending");
    expect(ana.account.access).toBe(false);
    const blockedCreate = await api.request("/api/properties", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${ana.token}` },
      body: JSON.stringify({ nome: "Ainda não" }),
    });
    expect(blockedCreate.status).toBe(402);

    const dono = await register(api, "Dono", "dono@example.com");
    expect(dono.account.status).toBe("active");
    expect(dono.isAdmin).toBe(true);
    const released = await grant(api, dono.token, "ana@example.com", "trial");
    expect(released.account.status).toBe("trial");
    expect(released.account.access).toBe(true);

    const property = await api.request("/api/properties", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${ana.token}` },
      body: JSON.stringify({ nome: "Apartamento do Cruzeiro", valorCentavos: 30_000_000, cidade: "Belo Horizonte", uf: "MG", quartos: 2, destaque: true }),
    });
    expect(property.status).toBe(201);
    const { property: home } = await jsonBody(property);

    const bruno = await register(api, "Bruno Lima", "bruno@example.com", "outra-senha", "Bruno");
    expect(bruno.account.status).toBe("pending");
    await grant(api, dono.token, "bruno@example.com", "trial");
    const hidden = await jsonBody(await api.request("/api/properties", { headers: { authorization: `Bearer ${bruno.token}` } }));
    expect(hidden.properties).toEqual([]);
    const denied = await api.request(`/api/properties/${home.id}/reactions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${bruno.token}` },
      body: JSON.stringify({ kind: "like" }),
    });
    expect(denied.status).toBe(404);

    const wrong = await api.request("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "ana@example.com", password: "errada-demais" }),
    });
    expect(wrong.status).toBe(401);

    const scrape = await api.request("/api/scrape", { method: "POST" });
    expect(scrape.status).toBe(404);
    const anonymous = await jsonBody(await api.request("/api/auth/me"));
    expect(anonymous.user).toBeNull();
  });

  it("faz match entre corretor e cliente e importa linha da Caixa", async () => {
    const api = app();
    const dono = await register(api, "Dono", "dono@example.com");
    const ana = await register(api, "Ana Correia", "ana@example.com", "senha-segura", "Ana Imóveis");
    await grant(api, dono.token, "ana@example.com", "active");
    const auth = { authorization: `Bearer ${ana.token}`, "content-type": "application/json" };
    const client = await jsonBody(await api.request("/api/clients", {
      method: "POST",
      headers: auth,
      body: JSON.stringify({
        name: "Marina Alves",
        email: "marina@example.com",
        password: "marina123",
        prefs: { priceMaxCentavos: 40_000_000, quartos: 2, cidades: ["Belo Horizonte"] },
      }),
    }));
    const { property } = await jsonBody(await api.request("/api/properties", {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ nome: "Apartamento em destaque", valorCentavos: 25_000_000, quartos: 2, cidade: "Belo Horizonte", destaque: true }),
    }));
    const liked = await jsonBody(await api.request(`/api/properties/${property.id}/reactions`, {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ kind: "like", clientId: client.client.id }),
    }));
    expect(liked.matched).toBe(true);

    const marina = await jsonBody(await api.request("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "marina@example.com", password: "marina123" }),
    }));
    const blocked = await api.request("/api/properties/import", {
      method: "POST",
      headers: { authorization: `Bearer ${marina.token}`, "content-type": "application/json" },
      body: JSON.stringify({ rows: [{ Nome: "Não pode" }], origin: "planilha" }),
    });
    expect(blocked.status).toBe(403);

    const imported = await jsonBody(await api.request("/api/properties/import", {
      method: "POST",
      headers: auth,
      body: JSON.stringify({
        origin: "caixa",
        rows: [{ "Nº do imóvel": "CX-1", UF: "MG", Cidade: "CONTAGEM", Bairro: "ELDORADO", Endereço: "RUA B", Preço: "150.000,00", "Modalidade de venda": "Venda Online" }],
      }),
    }));
    expect(imported.inserted).toBe(1);
    const portfolio = await jsonBody(await api.request("/api/properties?origin=caixa", { headers: { authorization: `Bearer ${ana.token}` } }));
    expect(portfolio.properties).toHaveLength(1);
    expect(portfolio.properties[0].origin).toBe("caixa");
    expect(portfolio.matches.some((match: { propertyId: string }) => match.propertyId === property.id)).toBe(true);

    const undone = await api.request(`/api/properties/${property.id}/reactions`, {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ kind: "dislike", clientId: client.client.id }),
    });
    expect((await jsonBody(undone)).matched).toBe(false);
  });

  it("aplica webhook da Hotmart e bloqueia carteira cancelada", async () => {
    const api = app();
    const open = await api.request("/api/webhooks/hotmart", {
      method: "POST",
      headers: { "content-type": "application/json", "x-hotmart-hottok": "errado" },
      body: JSON.stringify({ id: "evt-0", event: "PURCHASE_APPROVED" }),
    });
    expect(open.status).toBe(401);

    const pending = await jsonBody(await api.request("/api/webhooks/hotmart", {
      method: "POST",
      headers: { "content-type": "application/json", "x-hotmart-hottok": "segredo-teste" },
      body: JSON.stringify({ id: "evt-1", event: "PURCHASE_APPROVED", data: { product: { id: 55 }, buyer: { email: "pago@example.com" }, subscription: { subscriber: { code: "SUB1" } } } }),
    }));
    expect(pending.result).toBe("pending");

    const registered = await jsonBody(await api.request("/api/auth/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Pago Silva", email: "pago@example.com", password: "senha-segura", accountName: "Pago" }),
    }));
    expect(registered.account.status).toBe("active");

    const ignored = await jsonBody(await api.request("/api/webhooks/hotmart", {
      method: "POST",
      headers: { "content-type": "application/json", "x-hotmart-hottok": "segredo-teste" },
      body: JSON.stringify({ id: "evt-2", event: "PURCHASE_CANCELED", data: { product: { id: 999 }, buyer: { email: "pago@example.com" } } }),
    }));
    expect(ignored.result).toBe("ignored");

    const duplicate = await jsonBody(await api.request("/api/webhooks/hotmart", {
      method: "POST",
      headers: { "content-type": "application/json", "x-hotmart-hottok": "segredo-teste" },
      body: JSON.stringify({ id: "evt-1", event: "PURCHASE_APPROVED", data: { product: { id: 55 }, buyer: { email: "pago@example.com" } } }),
    }));
    expect(duplicate.result).toBe("duplicate");

    const canceled = await jsonBody(await api.request("/api/webhooks/hotmart", {
      method: "POST",
      headers: { "content-type": "application/json", "x-hotmart-hottok": "segredo-teste" },
      body: JSON.stringify({ id: "evt-3", event: "SUBSCRIPTION_CANCELLATION", data: { product: { id: 55 }, buyer: { email: "pago@example.com" } } }),
    }));
    expect(canceled.result).toBe("applied");
    const me = await jsonBody(await api.request("/api/auth/me", { headers: { authorization: `Bearer ${registered.token}` } }));
    expect(me.account.access).toBe(false);
    const blocked = await api.request("/api/properties", {
      method: "POST",
      headers: { authorization: `Bearer ${registered.token}`, "content-type": "application/json" },
      body: JSON.stringify({ nome: "Não entra" }),
    });
    expect(blocked.status).toBe(402);
  });

  it("guarda pedido de demonstração só para o admin", async () => {
    const api = app();
    const dono = await jsonBody(await api.request("/api/auth/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Dono", email: "dono@example.com", password: "senha-segura", accountName: "Melhor Casa" }),
    }));
    const ana = await jsonBody(await api.request("/api/auth/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Ana", email: "ana2@example.com", password: "senha-segura", accountName: "Ana" }),
    }));
    expect(dono.isAdmin).toBe(true);
    const honeypot = await api.request("/api/leads", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Bot", email: "bot@example.com", website: "http://spam" }),
    });
    expect(honeypot.status).toBe(201);
    await api.request("/api/leads", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Carla", email: "carla@example.com", phone: "31999990000", message: "Quero ver o Modo Match" }),
    });
    const forbidden = await api.request("/api/admin/leads", { headers: { authorization: `Bearer ${ana.token}` } });
    expect(forbidden.status).toBe(403);
    const leads = await jsonBody(await api.request("/api/admin/leads", { headers: { authorization: `Bearer ${dono.token}` } }));
    expect(leads.leads).toHaveLength(1);
    expect(leads.leads[0].email).toBe("carla@example.com");
  });

  it("não publica a senha de demonstração fora do localhost", async () => {
    const api = createApp(openMemoryDatabase(), { seedDemo: true, hotmartHottok: "segredo-teste" });
    const local = await jsonBody(await api.request("http://localhost/api/config"));
    expect(local.demo.email).toBe(DEMO.email);
    expect(local.whatsappNumber).toBe("5531988131611");
    const remote = await jsonBody(await api.request("http://example.com/api/config"));
    expect(remote.demo).toBeNull();
    expect(JSON.stringify(remote)).not.toContain(DEMO.password);
    const config = await jsonBody(await api.request("http://localhost/api/config"));
    expect(JSON.stringify(config)).not.toContain("segredo-teste");
    const login = await api.request("http://localhost/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: DEMO.email, password: DEMO.password }),
    });
    expect(login.status).toBe(200);
    const session = await jsonBody(login);
    const portfolio = await jsonBody(await api.request("http://localhost/api/properties", { headers: { authorization: `Bearer ${session.token}` } }));
    expect(portfolio.properties.length).toBeGreaterThan(3);
    expect(portfolio.matches.length).toBeGreaterThan(0);
    const client = await jsonBody(await api.request("http://localhost/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: DEMO.clientEmail, password: DEMO.clientPassword }),
    }));
    const clientView = await jsonBody(await api.request("http://localhost/api/properties", { headers: { authorization: `Bearer ${client.token}` } }));
    expect(clientView.properties.every((property: { notas: string }) => property.notas === "")).toBe(true);
    const unconfigured = createApp(openMemoryDatabase(), {});
    expect((await unconfigured.request("/api/webhooks/hotmart", { method: "POST", headers: { "content-type": "application/json", "x-hotmart-hottok": "x" }, body: "{}" })).status).toBe(503);
  });

  it("admin libera teste e também pode bloquear", async () => {
    const api = app();
    const dono = await register(api, "Dono", "dono@example.com");
    const ana = await register(api, "Ana Correia", "ana@example.com");
    await grant(api, dono.token, "ana@example.com", "trial");
    const during = await jsonBody(await api.request("/api/auth/me", { headers: { authorization: `Bearer ${ana.token}` } }));
    expect(during.account.access).toBe(true);
    expect(during.account.trialEndsAt).toBeTruthy();
    await grant(api, dono.token, "ana@example.com", "block");
    const after = await jsonBody(await api.request("/api/auth/me", { headers: { authorization: `Bearer ${ana.token}` } }));
    expect(after.account.status).toBe("blocked");
    expect(after.account.access).toBe(false);
    const selfBlock = await api.request(`/api/admin/accounts/${dono.account.id}`, {
      method: "POST",
      headers: { authorization: `Bearer ${dono.token}`, "content-type": "application/json" },
      body: JSON.stringify({ action: "block" }),
    });
    expect(selfBlock.status).toBe(400);
  });

  it("guarda foto por URL ou arquivo, isolada por conta", async () => {
    const api = app();
    const dono = await register(api, "Dono", "dono@example.com");
    const ana = await register(api, "Ana Correia", "ana@example.com");
    const bruno = await register(api, "Bruno Lima", "bruno@example.com", "outra-senha");
    await grant(api, dono.token, "ana@example.com", "active");
    await grant(api, dono.token, "bruno@example.com", "active");
    const auth = { authorization: `Bearer ${ana.token}`, "content-type": "application/json" };
    const created = await jsonBody(await api.request("/api/properties", {
      method: "POST",
      headers: auth,
      body: JSON.stringify({
        nome: "Casa com link",
        valorCentavos: 10_000_000,
        imagem: "javascript:alert(1)",
      }),
    }));
    expect(created.property.imagem).toBe("");
    expect(created.property.temFoto).toBe(false);
    const withUrl = await jsonBody(await api.request(`/api/properties/${created.property.id}`, {
      method: "PATCH",
      headers: auth,
      body: JSON.stringify({ imagem: "https://upload.wikimedia.org/wikipedia/commons/thumb/0/07/A_standard_house.jpg/960px-A_standard_house.jpg" }),
    }));
    expect(withUrl.property.imagem).toContain("upload.wikimedia.org");

    const raw = Buffer.alloc(70_000, 7);
    const dataBase64 = raw.toString("base64");
    const uploaded = await api.request(`/api/properties/${created.property.id}/foto`, {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ dataBase64, mime: "image/jpeg" }),
    });
    expect(uploaded.status).toBe(200);
    const foto = await api.request(`/api/properties/${created.property.id}/foto`, { headers: { authorization: `Bearer ${ana.token}` } });
    expect(foto.status).toBe(200);
    expect(foto.headers.get("content-type")).toBe("image/jpeg");
    expect(Buffer.from(await foto.arrayBuffer()).length).toBe(raw.length);
    const listed = await jsonBody(await api.request("/api/properties", { headers: { authorization: `Bearer ${ana.token}` } }));
    expect(listed.properties.find((item: { id: string }) => item.id === created.property.id).temFoto).toBe(true);
    expect(JSON.stringify(listed)).not.toContain(dataBase64.slice(0, 80));
    const foreign = await api.request(`/api/properties/${created.property.id}/foto`, { headers: { authorization: `Bearer ${bruno.token}` } });
    expect(foreign.status).toBe(404);
    const tooBig = Buffer.alloc(301 * 1024, 1).toString("base64");
    const rejected = await api.request(`/api/properties/${created.property.id}/foto`, {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ dataBase64: tooBig, mime: "image/jpeg" }),
    });
    expect(rejected.status).toBe(400);
  });
});
