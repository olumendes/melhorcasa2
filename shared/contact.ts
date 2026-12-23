export const DEFAULT_WHATSAPP_NUMBER = "5531988131611";
export const DEFAULT_ADMIN_EMAIL = "oluanmendes@gmail.com";

export function accessRequestMessage(name: string, email: string): string {
  return `Olá, Luan! Quero acesso ao MelhorCasa. Meu cadastro: ${name} - ${email}`;
}

export function demoRequestMessage(): string {
  return "Olá, Luan! Quero uma demonstração do MelhorCasa.";
}

export function whatsappAccessUrl(phone: string, message: string): string {
  const digits = String(phone || "").replace(/\D/g, "") || DEFAULT_WHATSAPP_NUMBER;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
