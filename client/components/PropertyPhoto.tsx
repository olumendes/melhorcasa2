import { useEffect, useState } from "react";
import { Home } from "lucide-react";

export function photoSrc(property: { id: string; imagem?: string; temFoto?: boolean }): string {
  if (property.temFoto) return `/api/properties/${property.id}/foto`;
  if (property.imagem && /^https?:\/\//i.test(property.imagem)) return property.imagem;
  return "";
}

export function PropertyPhoto({
  property,
  className = "",
  large = false,
}: {
  property: { id: string; nome?: string; imagem?: string; temFoto?: boolean };
  className?: string;
  large?: boolean;
}) {
  const src = photoSrc(property);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    setBroken(false);
  }, [src]);
  const frame = `overflow-hidden bg-casa-sand ${large ? "aspect-[4/3] w-full" : "shrink-0"} ${className || (large ? "" : "h-16 w-20")}`;
  if (!src || broken) {
    return (
      <div data-testid="foto-placeholder" className={`flex items-center justify-center text-casa-ink/40 ${frame}`} aria-hidden="true">
        <Home className={large ? "h-10 w-10" : "h-5 w-5"} />
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={property.nome ? `Foto de ${property.nome}` : "Foto do imóvel"}
      className={`object-cover ${frame}`}
      onError={() => setBroken(true)}
    />
  );
}
