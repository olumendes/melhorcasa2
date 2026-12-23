import "./global.css";

import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { createRoot } from "react-dom/client";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { RequireAuth } from "@/components/AppShell";
import { SessionProvider } from "@/lib/session";
import Landing from "./pages/Landing";
import Precos from "./pages/Precos";
import Entrar from "./pages/Entrar";
import Cadastrar from "./pages/Cadastrar";
import NotFound from "./pages/NotFound";
import Acesso from "./pages/Acesso";

const Carteira = lazy(() => import("./pages/app/Carteira"));
const Match = lazy(() => import("./pages/app/Match"));
const Ranking = lazy(() => import("./pages/app/Ranking"));
const Rejeitadas = lazy(() => import("./pages/app/Rejeitadas"));
const Leiloes = lazy(() => import("./pages/app/Leiloes"));
const Alertas = lazy(() => import("./pages/app/Alertas"));
const Cofrinho = lazy(() => import("./pages/app/Cofrinho"));
const Clientes = lazy(() => import("./pages/app/Clientes"));
const Conta = lazy(() => import("./pages/app/Conta"));
const Acessos = lazy(() => import("./pages/app/Acessos"));

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <SessionProvider>
          <Suspense fallback={<p className="bg-casa-paper p-8 text-center text-casa-ink">Carregando…</p>}>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/precos" element={<Precos />} />
            <Route path="/entrar" element={<Entrar />} />
            <Route path="/cadastrar" element={<Cadastrar />} />
            <Route path="/acesso" element={<Acesso />} />
            <Route path="/app" element={<RequireAuth />}>
              <Route index element={<Carteira />} />
              <Route path="match" element={<Match />} />
              <Route path="ranking" element={<Ranking />} />
              <Route path="rejeitadas" element={<Rejeitadas />} />
              <Route path="leiloes" element={<Leiloes />} />
              <Route path="alertas" element={<Alertas />} />
              <Route path="cofrinho" element={<Cofrinho />} />
              <Route path="clientes" element={<Clientes />} />
              <Route path="conta" element={<Conta />} />
              <Route path="acessos" element={<Acessos />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
          </Suspense>
        </SessionProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

createRoot(document.getElementById("root")!).render(<App />);
