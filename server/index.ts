import express from "express";
import { createApp, optionsFromEnv, type AppOptions } from "./app";
import { openFileDatabase } from "./node-db";

export function createServer(overrides: Partial<AppOptions> = {}) {
  const app = express();
  app.disable("x-powered-by");
  const api = createApp(openFileDatabase(), optionsFromEnv(process.env, overrides));

  app.use(async (req, res, next) => {
    const url = req.url || "/";
    if (!url.startsWith("/api")) return next();
    try {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      const body = chunks.length ? Buffer.concat(chunks) : undefined;
      const headers = new Headers();
      for (const [key, value] of Object.entries(req.headers)) {
        if (value == null) continue;
        if (Array.isArray(value)) value.forEach((item) => headers.append(key, item));
        else headers.set(key, String(value));
      }
      const request = new Request(`http://${req.headers.host || "localhost"}${url}`, {
        method: req.method,
        headers,
        body: req.method === "GET" || req.method === "HEAD" ? undefined : body,
      });
      const response = await api.fetch(request);
      res.statusCode = response.status;
      const cookies = typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [];
      response.headers.forEach((value, key) => {
        if (key.toLowerCase() === "set-cookie") return;
        res.setHeader(key, value);
      });
      if (cookies.length) res.setHeader("set-cookie", cookies);
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (error) {
      next(error);
    }
  });

  return app;
}
