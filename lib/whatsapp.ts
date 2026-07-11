const DEFAULT_WHATSAPP_NUMBER = "593999209345";
const DEFAULT_WHATSAPP_MESSAGE = "Hola, quiero información sobre los productos DyCosmetic.";

function toDigits(value: string) {
  return value.replace(/[^\d]/g, "");
}

export function getWhatsAppNumber() {
  const configured = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER;
  const normalized = configured ? toDigits(configured) : "";
  return normalized || DEFAULT_WHATSAPP_NUMBER;
}

export function buildWhatsAppUrl(message: string) {
  const safeMessage = message.trim() || DEFAULT_WHATSAPP_MESSAGE;
  return `https://wa.me/${getWhatsAppNumber()}?text=${encodeURIComponent(safeMessage)}`;
}

export function buildProductWhatsAppMessage(productName: string) {
  const safeName = productName.trim() || "un producto";
  return `Hola DyCosmetic, quiero información y disponibilidad de ${safeName}.`;
}

