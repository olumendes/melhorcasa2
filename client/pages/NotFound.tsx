import { Link } from "react-router-dom";
import { usePageTitle } from "@/lib/title";

export default function NotFound() {
  usePageTitle("Página não encontrada");
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-casa-paper px-4 text-center">
      <h1 className="font-serif text-5xl">Página não encontrada</h1>
      <p className="mt-3 text-muted-foreground">Esse endereço não faz parte do Melhor Casa.</p>
      <Link to="/" className="mt-6 underline">Voltar ao início</Link>
    </div>
  );
}
