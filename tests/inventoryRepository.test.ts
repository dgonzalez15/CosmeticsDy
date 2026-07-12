import { describe, expect, it } from "vitest";
import { DomainError } from "../lib/domain/errors";
import type { InventoryRecord } from "../lib/domain/types";
import { MemoryInventoryRepository } from "../lib/repositories/memory/inventoryRepository";

const clock = () => new Date("2026-07-11T20:00:00.000Z");
const balance = (productId: string, onHand: number, reserved = 0): InventoryRecord => ({ productId, onHand, reserved, available: onHand - reserved, reorderPoint: 2, version: 0, updatedAt: clock().toISOString() });

describe("inventario transaccional en memoria", () => {
  it("reserva, vende y registra movimientos", async () => {
    const repository = new MemoryInventoryRepository([balance("serum", 10)], clock);
    await repository.reserve({ items: [{ productId: "serum", quantity: 3 }], reference: "DY-001", idempotencyKey: "reserve-001" });
    expect(await repository.get("serum")).toMatchObject({ onHand: 10, reserved: 3, version: 1 });
    await repository.commitSale({ items: [{ productId: "serum", quantity: 3 }], reference: "DY-001", idempotencyKey: "sale-001" });
    expect(await repository.get("serum")).toMatchObject({ onHand: 7, reserved: 0, version: 2 });
    expect((await repository.listMovements("serum")).map((movement) => [movement.type, movement.quantity])).toEqual([["SALE", -3], ["RESERVATION", 3]]);
  });

  it("repetir una operación idempotente no duplica stock ni movimientos", async () => {
    const repository = new MemoryInventoryRepository([balance("serum", 10)], clock);
    const operation = { items: [{ productId: "serum", quantity: 2 }], reference: "DY-002", idempotencyKey: "reserve-002" };
    await repository.reserve(operation);
    await repository.reserve(operation);
    expect(await repository.get("serum")).toMatchObject({ reserved: 2, version: 1 });
    expect(await repository.listMovements("serum")).toHaveLength(1);
  });

  it("rechaza sobreventa sin modificar ninguno de los productos", async () => {
    const repository = new MemoryInventoryRepository([balance("serum", 10), balance("crema", 1)], clock);
    await expect(repository.reserve({ items: [{ productId: "serum", quantity: 2 }, { productId: "crema", quantity: 3 }], reference: "DY-003", idempotencyKey: "reserve-003" })).rejects.toMatchObject({ code: "INSUFFICIENT_STOCK" });
    expect(await repository.get("serum")).toMatchObject({ reserved: 0, version: 0 });
    expect(await repository.get("crema")).toMatchObject({ reserved: 0, version: 0 });
  });

  it("libera una reserva sin cambiar existencia física", async () => {
    const repository = new MemoryInventoryRepository([balance("serum", 10, 4)], clock);
    await repository.release({ items: [{ productId: "serum", quantity: 4 }], reference: "DY-004", idempotencyKey: "release-004" });
    expect(await repository.get("serum")).toMatchObject({ onHand: 10, reserved: 0 });
  });

  it("impide ajustar la existencia por debajo de la reserva", async () => {
    const repository = new MemoryInventoryRepository([balance("serum", 10, 4)], clock);
    await expect(repository.adjust({ productId: "serum", newOnHand: 3, note: "conteo", adminUserId: "admin", idempotencyKey: "adjust-005" })).rejects.toEqual(expect.objectContaining<Partial<DomainError>>({ code: "STOCK_BELOW_RESERVED" }));
    expect(await repository.get("serum")).toMatchObject({ onHand: 10, reserved: 4, version: 0 });
  });

  it("agrupa productos repetidos antes de validar la disponibilidad", async () => {
    const repository = new MemoryInventoryRepository([balance("serum", 5)], clock);
    await repository.reserve({ items: [{ productId: "serum", quantity: 2 }, { productId: "serum", quantity: 2 }], reference: "DY-006", idempotencyKey: "reserve-006" });
    expect(await repository.get("serum")).toMatchObject({ reserved: 4 });
  });
});
