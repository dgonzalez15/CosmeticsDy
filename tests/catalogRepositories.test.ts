import { GetCommand, ScanCommand, TransactWriteCommand, type DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { describe, expect, it, vi } from "vitest";
import type { CartRecord, InventoryRecord, ProductRecord } from "../lib/domain/types";
import { DynamoCartRepository } from "../lib/repositories/dynamodb/cartRepository";
import { DynamoProductRepository } from "../lib/repositories/dynamodb/productRepository";
import { MemoryCartRepository } from "../lib/repositories/memory/cartRepository";
import { MemoryProductRepository } from "../lib/repositories/memory/productRepository";

const now = "2026-07-11T20:00:00.000Z";
const product = (id: string, slug = id): ProductRecord => ({ id, slug, name: id, description: "", priceCents: 1200, active: true, createdAt: now, updatedAt: now });
const inventory = (productId: string): InventoryRecord => ({ productId, onHand: 10, reserved: 0, available: 10, reorderPoint: 2, version: 0, updatedAt: now });
const cart = (expiresAtEpoch: number): CartRecord => ({ id: "cart-1", tokenHash: "hash-1", items: [{ productId: "serum", quantity: 2 }], expiresAtEpoch, createdAt: now, updatedAt: now });

describe("repositorios en memoria de catálogo", () => {
  it("filtra productos inactivos y protege slugs únicos", async () => {
    const repository = new MemoryProductRepository([product("activo"), { ...product("oculto"), active: false }]);
    expect((await repository.list()).map(({ id }) => id)).toEqual(["activo"]);
    await expect(repository.create(product("otro", "activo"), inventory("otro"))).rejects.toThrow("PRODUCT_ALREADY_EXISTS");
  });

  it("no devuelve un carrito vencido aunque todavía esté almacenado", async () => {
    const repository = new MemoryCartRepository([cart(99)], () => 100);
    expect(await repository.getByTokenHash("hash-1")).toBeNull();
    expect(await repository.deleteExpired(100)).toBe(1);
  });
});

describe("repositorios DynamoDB de catálogo", () => {
  it("crea producto, bloqueo de slug e inventario en una sola transacción", async () => {
    const send = vi.fn(async (command: unknown) => command instanceof TransactWriteCommand ? {} : Promise.reject(new Error("Comando inesperado")));
    const repository = new DynamoProductRepository({ send } as unknown as DynamoDBDocumentClient, { products: "Products", inventory: "Inventory" });
    await repository.create(product("serum"), inventory("serum"));
    const command = send.mock.calls[0][0] as TransactWriteCommand;
    expect(command.input.TransactItems).toHaveLength(3);
    expect(command.input.TransactItems?.[1]?.Put?.Item).toMatchObject({ id: "SLUG#serum", productId: "serum" });
  });

  it("resuelve un slug mediante su bloqueo y luego obtiene el producto", async () => {
    const send = vi.fn(async (command: unknown) => {
      if (!(command instanceof GetCommand)) throw new Error("Comando inesperado");
      return command.input.Key?.id === "SLUG#serum"
        ? { Item: { id: "SLUG#serum", productId: "p-1", entityType: "SLUG" } }
        : { Item: { ...product("p-1", "serum"), id: "PRODUCT#p-1", productId: "p-1", entityType: "PRODUCT" } };
    });
    const repository = new DynamoProductRepository({ send } as unknown as DynamoDBDocumentClient, { products: "Products", inventory: "Inventory" });
    expect(await repository.getBySlug("serum")).toMatchObject({ id: "p-1", slug: "serum" });
  });

  it("pagina el catálogo completo y ordena por nombre", async () => {
    const send = vi.fn()
      .mockResolvedValueOnce({ Items: [{ ...product("zeta"), id: "PRODUCT#zeta", productId: "zeta", entityType: "PRODUCT" }], LastEvaluatedKey: { id: "next" } })
      .mockResolvedValueOnce({ Items: [{ ...product("alfa"), id: "PRODUCT#alfa", productId: "alfa", entityType: "PRODUCT" }] });
    const repository = new DynamoProductRepository({ send } as unknown as DynamoDBDocumentClient, { products: "Products", inventory: "Inventory" });
    expect((await repository.list()).map(({ id }) => id)).toEqual(["alfa", "zeta"]);
    expect(send.mock.calls.every(([command]) => command instanceof ScanCommand)).toBe(true);
  });

  it("oculta carritos vencidos antes de que actúe el TTL de DynamoDB", async () => {
    const send = vi.fn(async () => ({ Item: cart(99) }));
    const repository = new DynamoCartRepository({ send } as unknown as DynamoDBDocumentClient, "Carts", () => 100);
    expect(await repository.getByTokenHash("hash-1")).toBeNull();
  });
});
