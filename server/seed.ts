import type { PropertyDraft } from "../shared/types";
import { DEMO } from "./demo";
import type { SqlDb } from "./db";
import {
  createClient,
  createProperty,
  depositSavings,
  registerOwner,
  reorderProperties,
  setReaction,
  setSavingsGoal,
} from "./store";

function sample(partial: Partial<PropertyDraft> & Pick<PropertyDraft, "nome">): PropertyDraft {
  return {
    origin: "manual",
    tipo: "Apartamento",
    valorCentavos: 0,
    m2: 0,
    quartos: 0,
    banheiros: 0,
    vagas: 0,
    distanciaKm: null,
    localizacao: "",
    bairro: "",
    cidade: "Belo Horizonte",
    uf: "MG",
    link: "",
    imagem: "",
    descricao: "",
    modalidade: "",
    edital: "",
    matricula: "",
    aceitaFinanciamento: false,
    dataLeilao: "",
    destaque: false,
    tags: [],
    notas: "",
    ...partial,
  };
}

const SAMPLE_PROPERTIES: PropertyDraft[] = [
  sample({
    nome: "Apartamento na Savassi",
    tipo: "Apartamento",
    valorCentavos: 52_000_000,
    m2: 78,
    quartos: 2,
    banheiros: 1,
    vagas: 1,
    distanciaKm: 2.4,
    bairro: "Savassi",
    localizacao: "Rua Fernandes Tourinho, 320",
    destaque: true,
    tags: ["varanda", "pronto"],
    notas: "Imóvel de exemplo da carteira da Helena.",
  }),
  sample({
    nome: "Apartamento nos Funcionários",
    tipo: "Apartamento",
    valorCentavos: 43_000_000,
    m2: 72,
    quartos: 2,
    banheiros: 2,
    vagas: 1,
    distanciaKm: 3.1,
    bairro: "Funcionários",
    localizacao: "Rua da Bahia, 1140",
    destaque: true,
    notas: "Também encaixa no perfil da Marina. Curtir no Modo Match gera um match.",
  }),
  sample({
    nome: "Casa na Santa Tereza",
    tipo: "Casa",
    valorCentavos: 69_000_000,
    m2: 140,
    quartos: 3,
    banheiros: 2,
    vagas: 2,
    distanciaKm: 5,
    bairro: "Santa Tereza",
    localizacao: "Rua Conceição do Mato Dentro, 80",
    notas: "A Marina curtiu, mas não está em destaque: fica como curtida, sem match.",
  }),
  sample({
    nome: "Apartamento no Buritis",
    tipo: "Apartamento",
    valorCentavos: 38_500_000,
    m2: 65,
    quartos: 2,
    banheiros: 1,
    vagas: 1,
    distanciaKm: 12,
    bairro: "Buritis",
    localizacao: "Avenida Professor Mário Werneck, 2300",
  }),
  sample({
    nome: "Casa na Pampulha",
    tipo: "Casa",
    valorCentavos: 91_000_000,
    m2: 210,
    quartos: 4,
    banheiros: 3,
    vagas: 3,
    distanciaKm: 9,
    bairro: "São Luiz",
    localizacao: "Avenida Santa Rosa, 150",
  }),
  sample({
    origin: "caixa",
    nome: "Apartamento — Venda Direta Online (exemplo)",
    tipo: "Apartamento",
    valorCentavos: 21_000_000,
    m2: 54,
    quartos: 2,
    banheiros: 1,
    vagas: 1,
    bairro: "Centro",
    localizacao: "Rua dos Caetés, 200",
    modalidade: "Venda Direta Online",
    matricula: "EXEMPLO-1001",
    aceitaFinanciamento: true,
    notas: "Exemplo ilustrativo. Substitua pela lista oficial baixada no site da Caixa.",
  }),
  sample({
    origin: "caixa",
    nome: "Casa — 1º Leilão SFI (exemplo)",
    tipo: "Casa",
    valorCentavos: 17_500_000,
    m2: 90,
    quartos: 2,
    banheiros: 1,
    vagas: 1,
    cidade: "Ribeirão das Neves",
    bairro: "Centro",
    localizacao: "Rua das Acácias, 45",
    modalidade: "1º Leilão SFI",
    matricula: "EXEMPLO-1002",
    edital: "EXEMPLO-EDITAL",
    dataLeilao: "2027-01-15",
    notas: "Exemplo ilustrativo, não é um imóvel real da Caixa.",
  }),
];

export async function seedDemoData(db: SqlDb, adminEmails: string[]): Promise<void> {
  const existing = await db.get(`SELECT id FROM users WHERE email = ?`, [DEMO.email]);
  if (existing) return;

  const owner = await registerOwner(
    db,
    { name: DEMO.name, email: DEMO.email, password: DEMO.password, accountName: DEMO.accountName },
    adminEmails,
  );
  await db.run(`UPDATE accounts SET subscription_status = 'active', trial_ends_at = NULL WHERE id = ?`, [owner.account.id]);
  owner.account.status = "active";
  owner.account.access = true;
  owner.account.trialEndsAt = null;

  const client = await createClient(db, owner, {
    name: DEMO.clientName,
    email: DEMO.clientEmail,
    password: DEMO.clientPassword,
    prefs: {
      priceMaxCentavos: 60_000_000,
      m2: 70,
      quartos: 2,
      banheiros: 1,
      vagas: 1,
      distanciaKm: 8,
      bairros: ["Savassi", "Lourdes", "Funcionários"],
      cidades: ["Belo Horizonte"],
    },
  });

  const created = [];
  for (const draft of SAMPLE_PROPERTIES) {
    const property = await createProperty(db, owner, draft);
    if (property) created.push(property);
  }
  const find = (part: string) => created.find((property) => property.nome.includes(part));
  const savassi = find("Savassi");
  const santa = find("Santa Tereza");
  const buritis = find("Buritis");
  if (savassi) {
    await setReaction(db, owner, savassi.id, "like", client.id);
    await setReaction(db, owner, savassi.id, "like");
    await depositSavings(db, owner, 1_200_000);
    await setSavingsGoal(db, owner, savassi.id, "2027-06-30");
  }
  if (santa) await setReaction(db, owner, santa.id, "like", client.id);
  if (buritis) await setReaction(db, owner, buritis.id, "dislike", client.id);
  await reorderProperties(db, owner, created.map((property) => property.id));
  console.log(`Conta de demonstração pronta para ${DEMO.email}`);
}
