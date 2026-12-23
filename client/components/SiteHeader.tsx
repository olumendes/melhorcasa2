import { Link } from "react-router-dom";
import { Home } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWhatsappHref } from "@/components/WhatsAppButton";
import { useSession } from "@/lib/session";

export function Mark() {
  return (
    <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-casa-forest text-white">
      <Home className="h-5 w-5" />
    </span>
  );
}

export function SiteHeader() {
  const { me } = useSession();
  const demoHref = useWhatsappHref("demo");
  return (
    <header className="sticky top-0 z-20 border-b border-casa-sand bg-casa-paper/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <Link to="/" className="flex items-center gap-2 font-serif text-xl text-casa-ink">
          <Mark />
          Melhor Casa
        </Link>
        <nav className="flex items-center gap-2 text-sm">
          <Link to="/precos" className="hidden px-2 sm:inline">Preços</Link>
          <a href={demoHref} target="_blank" rel="noreferrer" className="hidden px-2 md:inline">Peça uma demonstração</a>
          {me ? (
            <Button asChild size="sm"><Link to="/app">Abrir carteira</Link></Button>
          ) : (
            <>
              <Button asChild size="sm" variant="outline"><Link to="/entrar">Entrar</Link></Button>
              <Button asChild size="sm"><Link to="/cadastrar">Começar teste</Link></Button>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-casa-sand px-4 py-8 text-sm text-muted-foreground">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 sm:flex-row sm:justify-between">
        <p>Melhor Casa · Belo Horizonte</p>
        <p>Carteira do corretor. Sem coleta de portais.</p>
      </div>
    </footer>
  );
}
