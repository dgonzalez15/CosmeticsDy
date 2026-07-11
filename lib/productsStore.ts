import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

export type Product = { id: string; slug: string; name: string; description?: string; price?: number; priceCents: number; category?: string; image?: string; stock: number; onHand: number; reserved: number; active: boolean };
type ProductInput = { name: string; description?: string; price?: number; category?: string; image?: string; active?: boolean; stock?: number };

function slugify(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "producto";
}

async function uniqueSlug(name: string, currentId?: string) {
  const base = slugify(name);
  for (let index = 0; index < 100; index++) {
    const slug = index ? `${base}-${index + 1}` : base;
    const found = await prisma.product.findUnique({ where: { slug }, select: { id: true } });
    if (!found || found.id === currentId) return slug;
  }
  return `${base}-${Date.now()}`;
}

const include = { category: true, images: { orderBy: { position: "asc" as const } }, inventory: true };
type ProductRow = Prisma.ProductGetPayload<{ include: typeof include }>;

function present(row: ProductRow): Product {
  const onHand = row.inventory?.onHand || 0;
  const reserved = row.inventory?.reserved || 0;
  return { id: row.id, slug: row.slug, name: row.name, description: row.description, price: row.priceCents / 100, priceCents: row.priceCents, category: row.category?.name || "", image: row.images[0]?.url || "", stock: Math.max(0, onHand - reserved), onHand, reserved, active: row.active };
}

export async function readProducts(includeInactive = false) {
  const rows = await prisma.product.findMany({ where: includeInactive ? {} : { active: true }, include, orderBy: { name: "asc" } });
  return rows.map(present);
}

export async function getProduct(idOrSlug: string) {
  const row = await prisma.product.findFirst({ where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] }, include });
  return row ? present(row) : null;
}

export async function createProduct(input: ProductInput) {
  const slug = await uniqueSlug(input.name);
  const categoryName = input.category?.trim();
  const row = await prisma.product.create({ data: {
    slug, name: input.name, description: input.description || "", priceCents: Math.round((input.price || 0) * 100), active: input.active ?? true,
    category: categoryName ? { connectOrCreate: { where: { slug: slugify(categoryName) }, create: { name: categoryName, slug: slugify(categoryName) } } } : undefined,
    images: input.image ? { create: { url: input.image, alt: input.name } } : undefined,
    inventory: { create: { onHand: Math.max(0, Math.trunc(input.stock || 0)) } },
  }, include });
  return present(row);
}

export async function updateProduct(id: string, patch: Partial<ProductInput>) {
  const existing = await prisma.product.findUnique({ where: { id }, include });
  if (!existing) return null;
  if (patch.stock !== undefined && patch.stock < (existing.inventory?.reserved || 0)) throw new Error("STOCK_BELOW_RESERVED");
  const categoryName = patch.category?.trim();
  const row = await prisma.$transaction(async (tx) => {
    if (patch.image !== undefined) {
      await tx.productImage.deleteMany({ where: { productId: id } });
      if (patch.image) await tx.productImage.create({ data: { productId: id, url: patch.image, alt: patch.name || existing.name } });
    }
    if (patch.stock !== undefined) await tx.inventoryBalance.upsert({ where: { productId: id }, update: { onHand: Math.max(0, Math.trunc(patch.stock)), version: { increment: 1 } }, create: { productId: id, onHand: Math.max(0, Math.trunc(patch.stock)) } });
    return tx.product.update({ where: { id }, data: {
      name: patch.name, slug: patch.name ? await uniqueSlug(patch.name, id) : undefined, description: patch.description,
      priceCents: patch.price === undefined ? undefined : Math.round(patch.price * 100), active: patch.active,
      category: patch.category === undefined ? undefined : categoryName ? { connectOrCreate: { where: { slug: slugify(categoryName) }, create: { name: categoryName, slug: slugify(categoryName) } } } : { disconnect: true },
    }, include });
  });
  return present(row);
}

export async function deleteProduct(id: string) {
  const result = await prisma.product.updateMany({ where: { id }, data: { active: false } });
  return result.count > 0;
}
