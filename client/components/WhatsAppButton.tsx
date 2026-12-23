import { useEffect, useState, type ReactNode } from "react";
import { accessRequestMessage, DEFAULT_WHATSAPP_NUMBER, demoRequestMessage, whatsappAccessUrl } from "@shared/contact";
import { Button } from "@/components/ui/button";
import { loadConfig } from "@/lib/config";
import { useSession } from "@/lib/session";

export function useWhatsappHref(mode: "demo" | "access" = "demo") {
  const { me } = useSession();
  const [phone, setPhone] = useState(DEFAULT_WHATSAPP_NUMBER);
  useEffect(() => {
    loadConfig().then((config) => {
      if (config.whatsappNumber) setPhone(config.whatsappNumber);
    }).catch(() => undefined);
  }, []);
  const message = mode === "access" && me
    ? accessRequestMessage(me.user.name, me.user.email)
    : me
      ? accessRequestMessage(me.user.name, me.user.email)
      : demoRequestMessage();
  return whatsappAccessUrl(phone, message);
}

export function WhatsAppButton({
  mode = "demo",
  children,
  className,
  size = "default",
}: {
  mode?: "demo" | "access";
  children: ReactNode;
  className?: string;
  size?: "default" | "sm" | "lg";
}) {
  const href = useWhatsappHref(mode);
  return (
    <Button asChild size={size} className={className}>
      <a href={href} target="_blank" rel="noreferrer">{children}</a>
    </Button>
  );
}
