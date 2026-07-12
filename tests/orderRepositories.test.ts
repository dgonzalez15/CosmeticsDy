import { GetCommand, TransactWriteCommand, type DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { describe, expect, it, vi } from "vitest";
import type { OrderRecord } from "../lib/domain/types";
import { DynamoGuestOrderRepository } from "../lib/repositories/dynamodb/orderRepository";
import { MemoryGuestOrderRepository } from "../lib/repositories/memory/orderRepository";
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

describe("pedidos invitados en memoria", () => {
  it("crea y consulta por identificador o número", async () => {
    const repository = new MemoryGuestOrderRepository();
    await repository.create(order());
    expect(await repository.getById("order-1")).toMatchObject({ number: "DY-20260711-ABC123" });
    expect(await repository.getByNumber("DY-20260711-ABC123")).toMatchObject({ id: "order-1" });
  });

  it("devuelve copias para proteger el pedido almacenado", async () => {
    const repository = new MemoryGuestOrderRepository([order()]);
    const first = await repository.getById("order-1");
    first!.items[0].quantity = 99;
    expect((await repository.getById("order-1"))?.items[0].quantity).toBe(1);
  });

  it("rechaza números públicos duplicados", async () => {
    const repository = new MemoryGuestOrderRepository([order()]);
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
});

describe("pedidos invitados en DynamoDB", () => {
  it("crea pedido y bloqueo de número en una sola transacción", async () => {
    const send = vi.fn(async (command: unknown) => {
      expect(command).toBeInstanceOf(TransactWriteCommand);
      return {};
    });
    const repository = new DynamoGuestOrderRepository({ send } as unknown as DynamoDBDocumentClient, "Orders");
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
    const repository = new DynamoGuestOrderRepository({ send } as unknown as DynamoDBDocumentClient, "Orders");
    expect(await repository.getByNumber("DY-20260711-ABC123")).toMatchObject({ id: "order-1" });
    expect(send).toHaveBeenCalledTimes(2);
  });
});
