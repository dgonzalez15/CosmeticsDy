import { randomUUID } from "node:crypto";
import {
  BatchGetCommand,
  DynamoDBDocumentClient,
  GetCommand,
  QueryCommand,
  TransactWriteCommand,
  type TransactWriteCommandInput,
} from "@aws-sdk/lib-dynamodb";
import { TransactionCanceledException } from "@aws-sdk/client-dynamodb";
import { DomainError } from "../../domain/errors";
import type { InventoryMovementRecord, InventoryRecord, MovementType } from "../../domain/types";
import type { InventoryRepository, StockMutationItem } from "../contracts";

export type InventoryTableNames = { inventory: string; movements: string; operations: string };
type MutationKind = "reserve" | "release" | "sale";

function aggregate(items: StockMutationItem[]) {
  const values = new Map<string, number>();
  for (const item of items) {
    if (!item.productId || !Number.isInteger(item.quantity) || item.quantity <= 0) throw new DomainError("INVALID_QUANTITY", "La cantidad debe ser un entero positivo", { productId: item.productId, quantity: item.quantity });
    values.set(item.productId, (values.get(item.productId) || 0) + item.quantity);
  }
  const result = [...values].map(([productId, quantity]) => ({ productId, quantity }));
  if (!result.length || result.length > 40) throw new DomainError("INVALID_QUANTITY", "Una operación debe contener entre 1 y 40 productos");
  return result;
}

export class DynamoInventoryRepository implements InventoryRepository {
  constructor(
    private readonly client: DynamoDBDocumentClient,
    private readonly tables: InventoryTableNames,
    private readonly now: () => Date = () => new Date(),
    private readonly id: () => string = randomUUID,
  ) {}

  async get(productId: string) {
    const result = await this.client.send(new GetCommand({ TableName: this.tables.inventory, Key: { productId }, ConsistentRead: true }));
    return result.Item ? this.toBalance(result.Item) : null;
  }

  async listMovements(productId: string, limit = 100) {
    const result = await this.client.send(new QueryCommand({
      TableName: this.tables.movements,
      KeyConditionExpression: "productId = :productId",
      ExpressionAttributeValues: { ":productId": productId },
      ScanIndexForward: false,
      Limit: Math.min(Math.max(limit, 1), 100),
    }));
    return (result.Items || []).map((item) => item as InventoryMovementRecord);
  }

  async adjust(input: { productId: string; newOnHand: number; note: string; adminUserId: string; idempotencyKey: string }) {
    if (!Number.isInteger(input.newOnHand) || input.newOnHand < 0) throw new DomainError("INVALID_QUANTITY", "La existencia debe ser un entero no negativo");
    if (await this.completed(input.idempotencyKey)) return this.required(input.productId);
    const current = await this.required(input.productId);
    if (input.newOnHand < current.reserved) throw new DomainError("STOCK_BELOW_RESERVED", "La existencia no puede ser menor que la reserva", { productId: input.productId, reserved: current.reserved });
    const timestamp = this.now().toISOString();
    const movement: InventoryMovementRecord & { createdAtId: string } = {
      id: this.id(), productId: input.productId, type: "ADJUSTMENT", quantity: input.newOnHand - current.onHand,
      idempotencyKey: input.idempotencyKey, note: input.note, adminUserId: input.adminUserId, createdAt: timestamp,
      createdAtId: `${timestamp}#${this.id()}`,
    };
    try {
      await this.client.send(new TransactWriteCommand({ TransactItems: [
        this.operationPut(input.idempotencyKey, "adjust", timestamp),
        { Update: {
          TableName: this.tables.inventory, Key: { productId: input.productId },
          ConditionExpression: "#version = :expectedVersion AND #reserved <= :newOnHand",
          UpdateExpression: "SET #onHand = :newOnHand, #available = :available, #version = #version + :one, #updatedAt = :updatedAt",
          ExpressionAttributeNames: { "#onHand": "onHand", "#reserved": "reserved", "#available": "available", "#version": "version", "#updatedAt": "updatedAt" },
          ExpressionAttributeValues: { ":expectedVersion": current.version, ":newOnHand": input.newOnHand, ":available": input.newOnHand - current.reserved, ":one": 1, ":updatedAt": timestamp },
        } },
        { Put: { TableName: this.tables.movements, Item: movement, ConditionExpression: "attribute_not_exists(productId)" } },
      ] }));
    } catch (error) {
      if (error instanceof TransactionCanceledException && await this.completed(input.idempotencyKey)) return this.required(input.productId);
      if (error instanceof TransactionCanceledException) throw new DomainError("STOCK_BELOW_RESERVED", "El inventario cambió mientras se realizaba el ajuste", { productId: input.productId });
      throw error;
    }
    return this.required(input.productId);
  }

  async reserve(input: { items: StockMutationItem[]; reference: string; idempotencyKey: string }) {
    return this.mutate("reserve", "RESERVATION", input, 1);
  }

  async release(input: { items: StockMutationItem[]; reference: string; idempotencyKey: string }) {
    return this.mutate("release", "RELEASE", input, -1);
  }

  async commitSale(input: { items: StockMutationItem[]; reference: string; idempotencyKey: string }) {
    return this.mutate("sale", "SALE", input, -1);
  }

  private async mutate(kind: MutationKind, movementType: MovementType, input: { items: StockMutationItem[]; reference: string; idempotencyKey: string }, movementSign: number) {
    const items = aggregate(input.items);
    if (await this.completed(input.idempotencyKey)) return this.getMany(items.map((item) => item.productId));
    const timestamp = this.now().toISOString();
    const transactItems: NonNullable<TransactWriteCommandInput["TransactItems"]> = [this.operationPut(input.idempotencyKey, kind, timestamp)];
    for (const item of items) {
      transactItems.push(this.inventoryUpdate(kind, item, timestamp));
      transactItems.push({ Put: { TableName: this.tables.movements, Item: {
        id: this.id(), productId: item.productId, createdAtId: `${timestamp}#${this.id()}`, type: movementType,
        quantity: movementSign * item.quantity, idempotencyKey: `${input.idempotencyKey}:${item.productId}`,
        reference: input.reference, createdAt: timestamp,
      }, ConditionExpression: "attribute_not_exists(productId)" } });
    }
    try {
      await this.client.send(new TransactWriteCommand({ TransactItems: transactItems }));
    } catch (error) {
      if (error instanceof TransactionCanceledException && await this.completed(input.idempotencyKey)) return this.getMany(items.map((item) => item.productId));
      if (error instanceof TransactionCanceledException) {
        const code = kind === "reserve" ? "INSUFFICIENT_STOCK" : "INSUFFICIENT_RESERVATION";
        throw new DomainError(code, kind === "reserve" ? "Stock insuficiente para completar la reserva" : "Reserva insuficiente para completar la operación");
      }
      throw error;
    }
    return this.getMany(items.map((item) => item.productId));
  }

  private inventoryUpdate(kind: MutationKind, item: StockMutationItem, timestamp: string) {
    const names = { "#onHand": "onHand", "#reserved": "reserved", "#available": "available", "#version": "version", "#updatedAt": "updatedAt" };
    const values = { ":quantity": item.quantity, ":one": 1, ":updatedAt": timestamp };
    if (kind === "reserve") return { Update: { TableName: this.tables.inventory, Key: { productId: item.productId }, ConditionExpression: "attribute_exists(productId) AND #available >= :quantity", UpdateExpression: "SET #reserved = #reserved + :quantity, #available = #available - :quantity, #version = #version + :one, #updatedAt = :updatedAt", ExpressionAttributeNames: names, ExpressionAttributeValues: values } };
    if (kind === "release") return { Update: { TableName: this.tables.inventory, Key: { productId: item.productId }, ConditionExpression: "attribute_exists(productId) AND #reserved >= :quantity", UpdateExpression: "SET #reserved = #reserved - :quantity, #available = #available + :quantity, #version = #version + :one, #updatedAt = :updatedAt", ExpressionAttributeNames: names, ExpressionAttributeValues: values } };
    return { Update: { TableName: this.tables.inventory, Key: { productId: item.productId }, ConditionExpression: "attribute_exists(productId) AND #reserved >= :quantity AND #onHand >= :quantity", UpdateExpression: "SET #onHand = #onHand - :quantity, #reserved = #reserved - :quantity, #version = #version + :one, #updatedAt = :updatedAt", ExpressionAttributeNames: names, ExpressionAttributeValues: values } };
  }

  private operationPut(idempotencyKey: string, kind: string, createdAt: string) {
    return { Put: { TableName: this.tables.operations, Item: { idempotencyKey, kind, createdAt }, ConditionExpression: "attribute_not_exists(idempotencyKey)" } };
  }

  private async completed(idempotencyKey: string) {
    const result = await this.client.send(new GetCommand({ TableName: this.tables.operations, Key: { idempotencyKey }, ConsistentRead: true }));
    return Boolean(result.Item);
  }

  private async required(productId: string) {
    const balance = await this.get(productId);
    if (!balance) throw new DomainError("INVENTORY_NOT_FOUND", "Inventario no encontrado", { productId });
    return balance;
  }

  private async getMany(productIds: string[]) {
    const result = await this.client.send(new BatchGetCommand({ RequestItems: { [this.tables.inventory]: { Keys: productIds.map((productId) => ({ productId })), ConsistentRead: true } } }));
    const values = (result.Responses?.[this.tables.inventory] || []).map((item) => this.toBalance(item));
    const byId = new Map(values.map((value) => [value.productId, value]));
    return productIds.map((productId) => {
      const value = byId.get(productId);
      if (!value) throw new DomainError("INVENTORY_NOT_FOUND", "Inventario no encontrado", { productId });
      return value;
    });
  }

  private toBalance(item: Record<string, unknown>): InventoryRecord {
    return item as InventoryRecord;
  }
}
