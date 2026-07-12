import type { InventoryRecord, ProductRecord } from "../../domain/types";
import type { ProductRepository } from "../contracts";

const clone = (product: ProductRecord): ProductRecord => ({ ...product });

export class MemoryProductRepository implements ProductRepository {
  private readonly products = new Map<string, ProductRecord>();
  private readonly inventory = new Map<string, InventoryRecord>();

  constructor(products: ProductRecord[] = [], private readonly onInventoryCreated?: (inventory: InventoryRecord) => void) {
    for (const product of products) this.products.set(product.id, clone(product));
  }

  async list(includeInactive = false) {
    return [...this.products.values()]
      .filter((product) => includeInactive || product.active)
      .sort((left, right) => left.name.localeCompare(right.name))
      .map(clone);
  }

  async getById(id: string) {
    const product = this.products.get(id);
    return product ? clone(product) : null;
  }

  async getBySlug(slug: string) {
    const product = [...this.products.values()].find((candidate) => candidate.slug === slug);
    return product ? clone(product) : null;
  }

  async create(product: ProductRecord, inventory: InventoryRecord) {
    if (this.products.has(product.id) || await this.getBySlug(product.slug)) throw new Error("PRODUCT_ALREADY_EXISTS");
    this.products.set(product.id, clone(product));
    this.inventory.set(product.id, { ...inventory });
    this.onInventoryCreated?.({ ...inventory });
    return clone(product);
  }

  async update(id: string, patch: Partial<Omit<ProductRecord, "id" | "createdAt">>) {
    const current = this.products.get(id);
    if (!current) return null;
    if (patch.slug && patch.slug !== current.slug && await this.getBySlug(patch.slug)) throw new Error("PRODUCT_SLUG_ALREADY_EXISTS");
    const definedPatch = Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined));
    const updated = { ...current, ...definedPatch, id: current.id, createdAt: current.createdAt } as ProductRecord;
    this.products.set(id, updated);
    return clone(updated);
  }
}
