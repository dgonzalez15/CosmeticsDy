import { TransactionCanceledException } from "@aws-sdk/client-dynamodb";
import { BatchGetCommand, GetCommand, TransactWriteCommand, type DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { describe, expect, it, vi } from "vitest";
import { DynamoInventoryRepository } from "../lib/repositories/dynamodb/inventoryRepository";

const tables = { inventory: "Inventory", movements: "Movements", operations: "Operations" };
const clock = () => new Date("2026-07-11T20:00:00.000Z");

function repository(send: ReturnType<typeof vi.fn>) {
  const client = { send } as unknown as DynamoDBDocumentClient;
  return new DynamoInventoryRepository(client, tables, clock, () => "fixed-id");
}

describe("inventario transaccional en DynamoDB", () => {
  it("reserva varios productos dentro de una sola transacción", async () => {
    const send = vi.fn(async (command: unknown) => {
      if (command instanceof GetCommand) return {};
      if (command instanceof TransactWriteCommand) return {};
      if (command instanceof BatchGetCommand) return { Responses: { Inventory: [
        { productId: "serum", onHand: 10, reserved: 2, available: 8, reorderPoint: 2, version: 1, updatedAt: clock().toISOString() },
        { productId: "crema", onHand: 5, reserved: 1, available: 4, reorderPoint: 2, version: 1, updatedAt: clock().toISOString() },
      ] } };
      throw new Error("Comando inesperado");
    });

    const result = await repository(send).reserve({
      items: [{ productId: "serum", quantity: 2 }, { productId: "crema", quantity: 1 }],
      reference: "DY-100",
      idempotencyKey: "reserve-100",
    });

    expect(result.map(({ productId, reserved }) => ({ productId, reserved }))).toEqual([
      { productId: "serum", reserved: 2 },
      { productId: "crema", reserved: 1 },
    ]);
    const transaction = send.mock.calls.map(([command]) => command).find((command) => command instanceof TransactWriteCommand) as TransactWriteCommand;
    expect(transaction.input.TransactItems).toHaveLength(5);
    expect(transaction.input.TransactItems?.[0]?.Put?.TableName).toBe("Operations");
    expect(transaction.input.TransactItems?.[1]?.Update?.ConditionExpression).toContain("#available >= :quantity");
  });

  it("no repite la transacción cuando la clave idempotente ya existe", async () => {
    const send = vi.fn(async (command: unknown) => {
      if (command instanceof GetCommand) return { Item: { idempotencyKey: "reserve-101" } };
      if (command instanceof BatchGetCommand) return { Responses: { Inventory: [
        { productId: "serum", onHand: 10, reserved: 2, available: 8, reorderPoint: 2, version: 1, updatedAt: clock().toISOString() },
      ] } };
      throw new Error("La operación duplicada no debe escribir");
    });

    await repository(send).reserve({ items: [{ productId: "serum", quantity: 2 }], reference: "DY-101", idempotencyKey: "reserve-101" });

    expect(send.mock.calls.some(([command]) => command instanceof TransactWriteCommand)).toBe(false);
  });

  it("convierte una cancelación condicional en error de stock insuficiente", async () => {
    const send = vi.fn(async (command: unknown) => {
      if (command instanceof GetCommand) return {};
      if (command instanceof TransactWriteCommand) throw new TransactionCanceledException({ message: "ConditionalCheckFailed", $metadata: {} });
      throw new Error("Comando inesperado");
    });

    await expect(repository(send).reserve({
      items: [{ productId: "serum", quantity: 20 }],
      reference: "DY-102",
      idempotencyKey: "reserve-102",
    })).rejects.toMatchObject({ code: "INSUFFICIENT_STOCK" });
  });
});
