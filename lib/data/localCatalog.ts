import type { InventoryRecord, ProductRecord } from "../domain/types";

const timestamp = "2026-07-11T00:00:00.000Z";

export const localProducts: ProductRecord[] = [
  { id: "serum-facial", slug: "serum-facial", name: "Sérum Facial Iluminador", description: "Fórmula ligera para hidratar y aportar luminosidad a la piel.", priceCents: 2490, category: "Cuidado facial", image: "/images/product-serum.svg", active: true, createdAt: timestamp, updatedAt: timestamp },
  { id: "crema-hidratante", slug: "crema-hidratante", name: "Crema Hidratante", description: "Hidratación diaria con una textura suave y de rápida absorción.", priceCents: 1990, category: "Cuidado facial", image: "/images/product-cream.svg", active: true, createdAt: timestamp, updatedAt: timestamp },
  { id: "aceite-nutritivo", slug: "aceite-nutritivo", name: "Aceite Nutritivo", description: "Aceite cosmético para complementar tu rutina de cuidado personal.", priceCents: 2250, category: "Cuidado corporal", image: "/images/product-oil.svg", active: true, createdAt: timestamp, updatedAt: timestamp },
  { id: "kit-rutina", slug: "kit-rutina", name: "Kit Rutina Esencial", description: "Selección práctica de esenciales para comenzar una rutina completa.", priceCents: 5490, category: "Kits", image: "/images/product-kit.svg", active: true, createdAt: timestamp, updatedAt: timestamp },
];

export const localInventory: InventoryRecord[] = localProducts.map((product, index) => ({
  productId: product.id,
  onHand: 12 + index * 3,
  reserved: 0,
  available: 12 + index * 3,
  reorderPoint: 3,
  version: 0,
  updatedAt: timestamp,
}));
