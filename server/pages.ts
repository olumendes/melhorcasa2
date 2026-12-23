import { createApp, optionsFromEnv } from "./app";
import { d1Adapter, type D1Like } from "./db";

export interface PagesEnv {
  DB?: D1Like;
  HOTMART_HOTTOK?: string;
  HOTMART_CHECKOUT_URL?: string;
  HOTMART_PRODUCT_ID?: string;
  ADMIN_EMAILS?: string;
  SEED_DEMO?: string;
  WHATSAPP_ACCESS_NUMBER?: string;
}

// O binding de D1 ou do SQLite em Durable Object vale só para a requisição
// atual. Guardar o adaptador da primeira chamada e reutilizar nas seguintes
// quebra o login no Worker de teste ("Erro interno").
export async function handlePagesRequest(context: { request: Request; env: PagesEnv }): Promise<Response> {
  if (!context.env?.DB) {
    return Response.json(
      { error: "Banco D1 não vinculado. Crie o banco e o binding DB antes de publicar." },
      { status: 500 },
    );
  }
  const app = createApp(d1Adapter(context.env.DB), optionsFromEnv(context.env));
  return Promise.resolve(app.fetch(context.request));
}
