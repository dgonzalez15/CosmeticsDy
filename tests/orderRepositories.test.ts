import { GetCommand, TransactWriteCommand, type DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { describe, expect, it, vi } from "vitest";
import type { OrderRecord } from "../lib/domain/types";
import { DynamoOrderRepository } from "../lib/repositories/dynamodb/orderRepository";
import { MemoryInventoryRepository } from "../lib/repositories/memory/inventoryRepository";
import { MemoryOrderRepository } from "../lib/repositories/memory/orderRepository";
import { createGuestOrder, findGuestOrder } from "../lib/orders";

const order = (): OrderRecord => ({
  id: "order-1",
  number: "DY-20260711-ABC123",
  lookupTokenHash: "hash",
  status: "PENDING_QUOTE",
  customerName: "Daniela González",
  customerEmail: "daniela@example.com",
  customerPhone: "0999999999",
  currency: "USD",
  subtotalCents: 2490,
  inventoryReserved: false,
  address: { province: "Pichincha", city: "Quito", line1: "Calle principal 123" },
  items: [{ id: "item-1", productId: "serum", productName: "Sérum", unitPriceCents: 2490, quantity: 1 }],
  createdAt: "2026-07-11T20:00:00.000Z",
  updatedAt: "2026-07-11T20:00:00.000Z",
});
const memory = (orders: OrderRecord[] = []) => new MemoryOrderRepository(new MemoryInventoryRepository([{ productId: "serum", onHand: 10, reserved: 0, available: 10, reorderPoint: 2, version: 0, updatedAt: order().createdAt }]), orders);

describe("pedidos invitados en memoria", () => {
  it("crea y consulta por identificador o número", async () => {
    const repository = memory();
    await repository.create(order());
    expect(await repository.getById("order-1")).toMatchObject({ number: "DY-20260711-ABC123" });
    expect(await repository.getByNumber("DY-20260711-ABC123")).toMatchObject({ id: "order-1" });
  });

  it("devuelve copias para proteger el pedido almacenado", async () => {
    const repository = memory([order()]);
    const first = await repository.getById("order-1");
    first!.items[0].quantity = 99;
    expect((await repository.getById("order-1"))?.items[0].quantity).toBe(1);
  });

  it("rechaza números públicos duplicados", async () => {
    const repository = memory([order()]);
    await expect(repository.create({ ...order(), id: "order-2" })).rejects.toThrow("ORDER_ALREADY_EXISTS");
  });

  it("valida el token y nunca expone su hash interno", async () => {
    const result = await createGuestOrder(
      { id: "cart-order-test", tokenHash: "cart-hash", items: [{ productId: "serum-facial", quantity: 1 }], expiresAtEpoch: 9999999999, createdAt: order().createdAt, updatedAt: order().updatedAt },
      { name: "Prueba", email: "TEST@example.com", phone: "0999999999", address: { province: "Pichincha", city: "Quito", line1: "Calle principal 123" } },
    );
    expect(await findGuestOrder(result.order.id, "token-incorrecto")).toBeNull();
    const found = await findGuestOrder(result.order.id, result.lookupToken);
    expect(found).toMatchObject({ id: result.order.id, customerEmail: "test@example.com" });
    expect(found).not.toHaveProperty("lookupTokenHash");
  });

  it("cotiza, reserva stock y cancela liberando la reserva", async () => {
    const inventory = new MemoryInventoryRepository([{ productId: "serum", onHand: 10, reserved: 0, available: 10, reorderPoint: 2, version: 0, updatedAt: order().createdAt }]);
    const repository = new MemoryOrderRepository(inventory, [order()]);
    const quoted = await repository.quoteAndReserve({ orderId: "order-1", shippingCents: 350, expiresAt: "2026-07-13T20:00:00.000Z", adminUserId: "admin", idempotencyKey: "quote:order-1" });
    expect(quoted).toMatchObject({ status: "AWAITING_PAYMENT", shippingCents: 350, totalCents: 2840, inventoryReserved: true });
    expect(await inventory.get("serum")).toMatchObject({ reserved: 1, available: 9 });

    const cancelled = await repository.changeStatus({ orderId: "order-1", expectedStatus: "AWAITING_PAYMENT", nextStatus: "CANCELLED", adminUserId: "admin", idempotencyKey: "cancel:order-1" });
    expect(cancelled).toMatchObject({ status: "CANCELLED", inventoryReserved: false });
    expect(await inventory.get("serum")).toMatchObject({ reserved: 0, available: 10 });
  });

  it("expira cotizaciones y no libera dos veces", async () => {
    const inventory = new MemoryInventoryRepository([{ productId: "serum", onHand: 10, reserved: 1, available: 9, reorderPoint: 2, version: 1, updatedAt: order().createdAt }]);
    const expiredOrder: OrderRecord = { ...order(), status: "AWAITING_PAYMENT", inventoryReserved: true, shippingQuote: { amountCents: 350, expiresAt: "2026-07-10T20:00:00.000Z", createdById: "admin", createdAt: order().createdAt } };
    const repository = new MemoryOrderRepository(inventory, [expiredOrder]);
    expect(await repository.expireReservations("2026-07-11T20:00:00.000Z")).toBe(1);
    expect(await repository.expireReservations("2026-07-11T20:00:00.000Z")).toBe(0);
    expect(await inventory.get("serum")).toMatchObject({ reserved: 0, available: 10 });
  });
});

describe("pedidos invitados en DynamoDB", () => {
  it("crea pedido y bloqueo de número en una sola transacción", async () => {
    const send = vi.fn(async (command: unknown) => {
      expect(command).toBeInstanceOf(TransactWriteCommand);
      return {};
    });
    const repository = new DynamoOrderRepository({ send } as unknown as DynamoDBDocumentClient, { orders: "Orders", inventory: "Inventory", movements: "Movements", operations: "Operations" });
    await repository.create(order());
    const command = send.mock.calls[0][0] as TransactWriteCommand;
    expect(command).toBeInstanceOf(TransactWriteCommand);
    expect(command.input.TransactItems).toHaveLength(2);
    expect(command.input.TransactItems?.[1]?.Put?.Item).toMatchObject({ id: "NUMBER#DY-20260711-ABC123", orderId: "order-1" });
  });

  it("consulta el bloqueo del número antes de recuperar el pedido", async () => {
    const send = vi.fn(async (command: unknown) => {
      if (!(command instanceof GetCommand)) throw new Error("Comando inesperado");
      return command.input.Key?.id === "NUMBER#DY-20260711-ABC123"
        ? { Item: { id: "NUMBER#DY-20260711-ABC123", orderId: "order-1" } }
        : { Item: { ...order(), id: "ORDER#order-1", orderId: "order-1", entityType: "ORDER" } };
    });
    const repository = new DynamoOrderRepository({ send } as unknown as DynamoDBDocumentClient, { orders: "Orders", inventory: "Inventory", movements: "Movements", operations: "Operations" });
    expect(await repository.getByNumber("DY-20260711-ABC123")).toMatchObject({ id: "order-1" });
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("cotiza y reserva el inventario en una única transacción", async () => {
    const quoted = { ...order(), status: "AWAITING_PAYMENT" as const, inventoryReserved: true, shippingCents: 350, totalCents: 2840 };
    let orderReads = 0;
    const send = vi.fn(async (command: unknown) => {
      if (command instanceof GetCommand && command.input.TableName === "Operations") return {};
      if (command instanceof GetCommand) {
        orderReads++;
        const value = orderReads === 1 ? order() : quoted;
        return { Item: { ...value, id: "ORDER#order-1", orderId: "order-1", entityType: "ORDER" } };
      }
      if (command instanceof TransactWriteCommand) return {};
      throw new Error("Comando inesperado");
    });
    const repository = new DynamoOrderRepository({ send } as unknown as DynamoDBDocumentClient, { orders: "Orders", inventory: "Inventory", movements: "Movements", operations: "Operations" }, () => new Date("2026-07-11T20:00:00.000Z"), () => "fixed-id");
    const result = await repository.quoteAndReserve({ orderId: "order-1", shippingCents: 350, expiresAt: "2026-07-13T20:00:00.000Z", adminUserId: "admin", idempotencyKey: "quote:order-1" });
    expect(result).toMatchObject({ status: "AWAITING_PAYMENT", inventoryReserved: true });
    const transaction = send.mock.calls.map(([command]) => command).find((command) => command instanceof TransactWriteCommand) as TransactWriteCommand;
    expect(transaction.input.TransactItems).toHaveLength(4);
    expect(transaction.input.TransactItems?.map((item) => item.Put?.TableName || item.Update?.TableName)).toEqual(["Operations", "Inventory", "Movements", "Orders"]);
    expect(transaction.input.TransactItems?.[3]?.Update?.ConditionExpression).toContain("#status = :pending");
  });
});
