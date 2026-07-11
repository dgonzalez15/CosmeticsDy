type ProductPayload = {
  name: string;
  description: string;
  price: number;
  category: string;
  image: string;
  active?: boolean;
  stock?: number;
};

type ValidationResult<T> = { ok: true; data: T } | { ok: false; error: string };

const MAX_NAME_LENGTH = 120;
const MAX_DESCRIPTION_LENGTH = 1000;
const MAX_CATEGORY_LENGTH = 80;
const MAX_IMAGE_LENGTH = 600;
const MAX_PRICE = 100000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sanitizeText(value: unknown, maxLength: number) {
  if (typeof value !== "string") return "";
  const trimmed = value
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return trimmed.slice(0, maxLength);
}

function parsePrice(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value.trim());
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function normalizePrice(value: unknown) {
  const parsed = parsePrice(value);
  if (parsed < 0) return 0;
  if (parsed > MAX_PRICE) return MAX_PRICE;
  return Math.round(parsed * 100) / 100;
}

function sanitizeImage(value: unknown) {
  const normalized = sanitizeText(value, MAX_IMAGE_LENGTH);
  if (!normalized) return "";

  if (normalized.startsWith("/")) return normalized;

  try {
    const url = new URL(normalized);
    return url.protocol === "https:" || url.protocol === "http:" ? normalized : "";
  } catch {
    return "";
  }
}

export function normalizeProductPayload(input: Partial<ProductPayload>) {
  return {
    name: sanitizeText(input.name, MAX_NAME_LENGTH),
    description: sanitizeText(input.description, MAX_DESCRIPTION_LENGTH),
    price: normalizePrice(input.price),
    category: sanitizeText(input.category, MAX_CATEGORY_LENGTH),
    image: sanitizeImage(input.image),
    active: typeof input.active === "boolean" ? input.active : true,
    stock: typeof input.stock === "number" && Number.isInteger(input.stock) && input.stock >= 0 ? input.stock : 0,
  };
}

export function parseCreateProductPayload(value: unknown): ValidationResult<ProductPayload> {
  if (!isRecord(value)) {
    return { ok: false, error: "El body debe ser un objeto JSON válido." };
  }

  const normalized = normalizeProductPayload(value);
  if (!normalized.name) {
    return { ok: false, error: "El nombre del producto es obligatorio." };
  }
  if ("price" in value && (typeof value.price !== "number" && typeof value.price !== "string" || !Number.isFinite(Number(value.price)) || Number(value.price) < 0 || Number(value.price) > MAX_PRICE)) return { ok: false, error: "El precio es inválido." };
  if ("stock" in value && (typeof value.stock !== "number" || !Number.isInteger(value.stock) || value.stock < 0)) return { ok: false, error: "El stock es inválido." };

  return { ok: true, data: normalized };
}

export function parseUpdateProductPayload(
  value: unknown
): ValidationResult<Partial<ProductPayload>> {
  if (!isRecord(value)) {
    return { ok: false, error: "El body debe ser un objeto JSON válido." };
  }

  const allowedKeys = ["name", "description", "price", "category", "image", "active", "stock"] as const;
  const hasUpdatableField = allowedKeys.some((key) => key in value);

  if (!hasUpdatableField) {
    return { ok: false, error: "No se enviaron campos válidos para actualizar." };
  }

  const normalized = normalizeProductPayload(value);
  const patch: Partial<ProductPayload> = {};

  if ("name" in value) {
    if (!normalized.name) return { ok: false, error: "El nombre no puede quedar vacío." };
    patch.name = normalized.name;
  }
  if ("description" in value) patch.description = normalized.description;
  if ("price" in value) patch.price = normalized.price;
  if ("category" in value) patch.category = normalized.category;
  if ("image" in value) patch.image = normalized.image;
  if ("active" in value && typeof value.active === "boolean") patch.active = value.active;
  if ("stock" in value && typeof value.stock === "number" && Number.isInteger(value.stock) && value.stock >= 0) patch.stock = value.stock;

  return { ok: true, data: patch };
}

export function isValidProductId(id: string) {
  return /^[a-zA-Z0-9][a-zA-Z0-9-_]{2,127}$/.test(id);
}
