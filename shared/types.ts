export type UserRole = "owner" | "client";
export type SubscriptionStatus = "pending" | "blocked" | "trial" | "active" | "past_due" | "canceled";
export type PropertyOrigin = "manual" | "planilha" | "caixa";
export type ReactionKind = "like" | "dislike";

export interface Prefs {
  priceMaxCentavos: number | null;
  m2: number | null;
  quartos: number | null;
  banheiros: number | null;
  vagas: number | null;
  distanciaKm: number | null;
  bairros: string[];
  cidades: string[];
}

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  prefs: Prefs;
}

export interface PublicAccount {
  id: string;
  name: string;
  plan: string;
  status: SubscriptionStatus;
  trialEndsAt: string | null;
  access: boolean;
  checkoutUrl: string;
}

export interface MeResponse {
  user: PublicUser;
  account: PublicAccount;
  isAdmin: boolean;
}

export interface Property {
  id: string;
  origin: PropertyOrigin;
  nome: string;
  tipo: string;
  valorCentavos: number;
  m2: number;
  quartos: number;
  banheiros: number;
  vagas: number;
  distanciaKm: number | null;
  localizacao: string;
  bairro: string;
  cidade: string;
  uf: string;
  link: string;
  imagem: string;
  temFoto: boolean;
  descricao: string;
  modalidade: string;
  edital: string;
  matricula: string;
  aceitaFinanciamento: boolean;
  dataLeilao: string;
  destaque: boolean;
  prioridade: number;
  tags: string[];
  notas: string;
  createdAt: string;
}

export interface PropertyDraft {
  origin: PropertyOrigin;
  nome: string;
  tipo: string;
  valorCentavos: number;
  m2: number;
  quartos: number;
  banheiros: number;
  vagas: number;
  distanciaKm: number | null;
  localizacao: string;
  bairro: string;
  cidade: string;
  uf: string;
  link: string;
  imagem: string;
  descricao: string;
  modalidade: string;
  edital: string;
  matricula: string;
  aceitaFinanciamento: boolean;
  dataLeilao: string;
  destaque: boolean;
  tags: string[];
  notas: string;
}

export interface ReactionRecord {
  userId: string;
  propertyId: string;
  kind: ReactionKind;
}

export interface MatchRecord {
  clientId: string;
  propertyId: string;
  createdAt: string;
}

export interface AlertRecord {
  id: string;
  propertyId: string | null;
  message: string;
  readAt: string | null;
  createdAt: string;
}

export interface SavingsGoal {
  propertyId: string;
  targetDate: string;
}

export interface SavingsState {
  totalCentavos: number;
  goals: SavingsGoal[];
}

export interface LeadRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
  message: string;
  createdAt: string;
}
