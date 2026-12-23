import { useEffect, useState } from "react";
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { pathAfterAuth } from "@/lib/destination";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { Mark } from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";

const LINKS = [
  ["/app", "Carteira"],
  ["/app/match", "Modo Match"],
  ["/app/ranking", "Ranking"],
  ["/app/rejeitadas", "Rejeitadas"],
  ["/app/leiloes", "Leilões Caixa"],
  ["/app/alertas", "Alertas"],
  ["/app/cofrinho", "Cofrinho"],
];

export function RequireAuth() {
  const { loading, me } = useSession();
  if (loading) return <p className="p-8 text-center">Carregando…</p>;
  if (!me) return <Navigate to="/entrar" replace state={{ from: location.pathname }} />;
  if (!me.account.access) return <Navigate to={pathAfterAuth(me)} replace />;
  return <AppShell />;
}

function AppShell() {
  const { me, logout } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (!me?.account.access) return;
    api<{ unread: number }>("/api/alerts").then((data) => setUnread(data.unread)).catch(() => setUnread(0));
  }, [me, location.pathname]);

  if (!me) return null;
  const links = me.user.role === "owner" ? [...LINKS, ["/app/clientes", "Clientes"]] : [...LINKS];
  if (me.isAdmin) links.push(["/app/acessos", "Acessos"]);
  links.push(["/app/conta", "Conta"]);

  return (
    <div className="min-h-screen bg-casa-paper text-casa-ink">
      <header className="sticky top-0 z-20 border-b border-casa-sand bg-casa-paper/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <Link to="/app" className="flex items-center gap-2 font-serif text-xl">
            <Mark />
            Melhor Casa
          </Link>
          <div className="flex items-center gap-2 text-sm">
            <span className="hidden text-muted-foreground sm:inline">{me.user.name}</span>
            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                await logout();
                navigate("/");
              }}
            >
              Sair
            </Button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 pb-3">
          {links.map(([href, label]) => (
            <NavLink
              key={href}
              to={href}
              end={href === "/app"}
              className={({ isActive }) =>
                `whitespace-nowrap rounded-full px-3 py-1.5 text-sm ${isActive ? "bg-casa-forest text-white" : "text-casa-ink hover:bg-casa-sand"}`
              }
            >
              {label}
              {href === "/app/alertas" && unread > 0 ? ` (${unread})` : ""}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">
        {me.account.status === "trial" && me.account.trialEndsAt && (
          <p className="mb-4 rounded-xl bg-casa-sand px-4 py-3 text-sm">
            Teste grátis até {new Date(me.account.trialEndsAt).toLocaleDateString("pt-BR")}. A carteira fica salva na sua conta.
          </p>
        )}
        <Outlet />
      </main>
    </div>
  );
}
