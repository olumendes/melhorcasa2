import { handlePagesRequest, type PagesEnv } from "../../server/pages";

export function onRequest(context: { request: Request; env: PagesEnv }) {
  return handlePagesRequest(context);
}
