import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { createServer } from "./index";

const app = createServer();
const port = process.env.PORT || 3000;
const distPath = path.join(path.dirname(fileURLToPath(import.meta.url)), "../spa");

app.use(express.static(distPath));
app.get("*", (req, res) => {
  if (req.path.startsWith("/api/")) return res.status(404).json({ error: "Não encontrado" });
  res.sendFile(path.join(distPath, "index.html"));
});

app.listen(port, () => {
  console.log(`Melhor Casa em http://localhost:${port}`);
});
