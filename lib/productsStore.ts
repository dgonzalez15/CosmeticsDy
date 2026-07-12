import { randomUUID } from "node:crypto";
import type { ProductRecord } from "./domain/types";
import { repositories } from "./repositories";

export type Product = { id: string; slug: string; name: string; description?: string; price?: number; priceCents: number; category?: string; image?: string; stock: number; onHand: number; reserved: number; active: boolean };
type ProductInput = { name: string; description?: string; price?: number; category?: string; image?: string; active?: boolean; stock?: number };

function slugify(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "producto";
}

async function uniqueSlug(name: string, currentId?: string) {
  const base = slugify(name);
  for (let index = 0; index < 100; index++) {
    const slug = index ? `${base}-${index + 1}` : base;
    const found = await repositories.products.getBySlug(slug);
    if (!found || found.id === currentId) return slug;
  }
  return `${base}-${Date.now()}`;
}

async function present(row: ProductRecord): Promise<Product> {
  const inventory = await repositories.inventory.get(row.id);
  const onHand = inventory?.onHand || 0;
  const reserved = inventory?.reserved || 0;
  return { ...row, description: row.description, price: row.priceCents / 100, stock: Math.max(0, onHand - reserved), onHand, reserved };
}

export async function readProducts(includeInactive = false) {
  return Promise.all((await repositories.products.list(includeInactive)).map(present));
}

export async function getProduct(idOrSlug: string) {
  const row = await repositories.products.getById(idOrSlug) || await repositories.products.getBySlug(idOrSlug);
  return row ? present(row) : null;
}

export async function createProduct(input: ProductInput) {
  const now = new Date().toISOString();
  const id = randomUUID();
  const record: ProductRecord = { id, slug: await uniqueSlug(input.name), name: input.name, description: input.description || "", priceCents: Math.round((input.price || 0) * 100), category: input.category?.trim() || "", image: input.image || "", active: input.active ?? true, createdAt: now, updatedAt: now };
  const stock = Math.max(0, Math.trunc(input.stock || 0));
  await repositories.products.create(record, { productId: id, onHand: stock, reserved: 0, available: stock, reorderPoint: 3, version: 0, updatedAt: now });
  return present(record);
}

export async function updateProduct(id: string, patch: Partial<ProductInput>) {
  const existing = await repositories.products.getById(id);
  if (!existing) return null;
  if (patch.stock !== undefined) {
    await repositories.inventory.adjust({ productId: id, newOnHand: Math.max(0, Math.trunc(patch.stock)), note: "Actualización de producto", adminUserId: "admin", idempotencyKey: `product-stock:${id}:${randomUUID()}` });
  }
  const updated = await repositories.products.update(id, {
    name: patch.name,
    slug: patch.name ? await uniqueSlug(patch.name, id) : undefined,
    description: patch.description,
    priceCents: patch.price === undefined ? undefined : Math.round(patch.price * 100),
    category: patch.category?.trim(),
    image: patch.image,
    active: patch.active,
    updatedAt: new Date().toISOString(),
  });
  return updated ? present(updated) : null;
}

export async function deleteProduct(id: string) {
  return Boolean(await repositories.products.update(id, { active: false, updatedAt: new Date().toISOString() }));
}
