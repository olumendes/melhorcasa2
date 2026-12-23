export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  plan TEXT NOT NULL DEFAULT 'profissional',
  subscription_status TEXT NOT NULL DEFAULT 'trial',
  trial_ends_at TEXT,
  hotmart_subscriber_code TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL,
  pref_price_max_centavos INTEGER,
  pref_m2 INTEGER,
  pref_quartos INTEGER,
  pref_banheiros INTEGER,
  pref_vagas INTEGER,
  pref_distancia_km REAL,
  pref_bairros TEXT,
  pref_cidades TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS properties (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  origin TEXT NOT NULL,
  nome TEXT NOT NULL,
  tipo TEXT,
  valor_centavos INTEGER NOT NULL DEFAULT 0,
  m2 INTEGER NOT NULL DEFAULT 0,
  quartos INTEGER NOT NULL DEFAULT 0,
  banheiros INTEGER NOT NULL DEFAULT 0,
  vagas INTEGER NOT NULL DEFAULT 0,
  distancia_km REAL,
  localizacao TEXT,
  bairro TEXT,
  cidade TEXT,
  uf TEXT,
  link TEXT,
  imagem TEXT,
  tem_foto INTEGER NOT NULL DEFAULT 0,
  descricao TEXT,
  modalidade TEXT,
  edital TEXT,
  matricula TEXT,
  aceita_financiamento INTEGER NOT NULL DEFAULT 0,
  data_leilao TEXT,
  destaque INTEGER NOT NULL DEFAULT 0,
  prioridade INTEGER NOT NULL DEFAULT 0,
  tags TEXT,
  notas TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reactions (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  property_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (user_id, property_id)
);

CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  client_id TEXT NOT NULL,
  property_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (client_id, property_id)
);

CREATE TABLE IF NOT EXISTS alerts (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  property_id TEXT,
  message TEXT NOT NULL,
  read_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS savings (
  user_id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  total_centavos INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS savings_goals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  property_id TEXT NOT NULL,
  target_date TEXT NOT NULL,
  UNIQUE (user_id, property_id)
);

CREATE TABLE IF NOT EXISTS leads (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  message TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS hotmart_events (
  id TEXT PRIMARY KEY,
  event_name TEXT NOT NULL,
  email TEXT,
  payload TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pending_subscriptions (
  email TEXT PRIMARY KEY,
  status TEXT NOT NULL,
  subscriber_code TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS property_photo_chunks (
  property_id TEXT NOT NULL,
  account_id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  mime TEXT NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (property_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_properties_account ON properties(account_id);
CREATE INDEX IF NOT EXISTS idx_users_account ON users(account_id);
CREATE INDEX IF NOT EXISTS idx_reactions_account ON reactions(account_id);
CREATE INDEX IF NOT EXISTS idx_alerts_user ON alerts(user_id);
`;
