import { randomUUID } from "node:crypto";
import { TransactionCanceledException } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, ScanCommand, TransactWriteCommand, type TransactWriteCommandInput } from "@aws-sdk/lib-dynamodb";
import type { OrderRecord, OrderStatus } from "../../domain/types";
import type { OrderRepository } from "../contracts";

const orderKey = (id: string) => `ORDER#${id}`;
const numberKey = (number: string) => `NUMBER#${number}`;
const transitions: Partial<Record<OrderStatus, OrderStatus[]>> = { PENDING_QUOTE: ["CANCELLED"], AWAITING_PAYMENT: ["CANCELLED", "EXPIRED"], PAID: ["PROCESSING"], PROCESSING: ["SHIPPED"], SHIPPED: ["COMPLETED"] };
export type OrderTableNames = { orders: string; inventory: string; movements: string; operations: string };

export class DynamoOrderRepository implements OrderRepository {
  constructor(private readonly client: DynamoDBDocumentClient, private readonly tables: OrderTableNames, private readonly now: () => Date = () => new Date(), private readonly id: () => string = randomUUID) {}

  async create(order: OrderRecord) {
    await this.client.send(new TransactWriteCommand({ TransactItems: [
      { Put: { TableName: this.tables.orders, Item: { ...order, id: orderKey(order.id), orderId: order.id, entityType: "ORDER" }, ConditionExpression: "attribute_not_exists(id)" } },
      { Put: { TableName: this.tables.orders, Item: { id: numberKey(order.number), orderId: order.id, entityType: "ORDER_NUMBER" }, ConditionExpression: "attribute_not_exists(id)" } },
    ] })); return { ...order };
  }

  async getById(id: string) { const result = await this.client.send(new GetCommand({ TableName: this.tables.orders, Key: { id: orderKey(id) }, ConsistentRead: true })); return result.Item ? this.toOrder(result.Item, id) : null; }
  async getByNumber(number: string) { const lock = await this.client.send(new GetCommand({ TableName: this.tables.orders, Key: { id: numberKey(number) }, ConsistentRead: true })); return typeof lock.Item?.orderId === "string" ? this.getById(lock.Item.orderId) : null; }

  async listByStatus(status?: OrderStatus, limit = 100) {
    const maximum = Math.min(Math.max(limit, 1), 100);
    const orders: OrderRecord[] = [];
    let ExclusiveStartKey: Record<string, unknown> | undefined;
    do {
      const result = await this.client.send(new ScanCommand({ TableName: this.tables.orders, FilterExpression: status ? "#entityType = :order AND #status = :status" : "#entityType = :order", ExpressionAttributeNames: { "#entityType": "entityType", ...(status ? { "#status": "status" } : {}) }, ExpressionAttributeValues: { ":order": "ORDER", ...(status ? { ":status": status } : {}) }, ExclusiveStartKey }));
      orders.push(...(result.Items || []).map((item) => this.toOrder(item, String(item.orderId))));
      ExclusiveStartKey = result.LastEvaluatedKey;
    } while (ExclusiveStartKey && orders.length < maximum);
    return orders.sort((left, right) => right.createdAt.localeCompare(left.createdAt)).slice(0, maximum);
  }

  async quoteAndReserve(input: { orderId: string; shippingCents: number; note?: string; expiresAt: string; adminUserId: string; idempotencyKey: string }) {
    if (await this.completed(input.idempotencyKey)) return this.required(input.orderId);
    const order = await this.required(input.orderId);
    if (order.status !== "PENDING_QUOTE" || order.inventoryReserved || order.items.length > 48) throw new Error("INVALID_ORDER");
    const timestamp = this.now().toISOString();
    const writes: NonNullable<TransactWriteCommandInput["TransactItems"]> = [this.operation(input.idempotencyKey, "quote", timestamp)];
    for (const item of order.items) {
      writes.push({ Update: { TableName: this.tables.inventory, Key: { productId: item.productId }, ConditionExpression: "attribute_exists(productId) AND #available >= :quantity", UpdateExpression: "SET #reserved = #reserved + :quantity, #available = #available - :quantity, #version = #version + :one, #updatedAt = :updatedAt", ExpressionAttributeNames: { "#reserved": "reserved", "#available": "available", "#version": "version", "#updatedAt": "updatedAt" }, ExpressionAttributeValues: { ":quantity": item.quantity, ":one": 1, ":updatedAt": timestamp } } });
      writes.push({ Put: { TableName: this.tables.movements, Item: { id: this.id(), productId: item.productId, createdAtId: `${timestamp}#${this.id()}`, type: "RESERVATION", quantity: item.quantity, idempotencyKey: `${input.idempotencyKey}:${item.productId}`, reference: order.number, createdAt: timestamp }, ConditionExpression: "attribute_not_exists(productId)" } });
    }
    writes.push({ Update: { TableName: this.tables.orders, Key: { id: orderKey(order.id) }, ConditionExpression: "#status = :pending AND #inventoryReserved = :false", UpdateExpression: "SET #status = :awaiting, #inventoryReserved = :true, shippingCents = :shipping, totalCents = :total, shippingQuote = :quote, updatedAt = :updatedAt", ExpressionAttributeNames: { "#status": "status", "#inventoryReserved": "inventoryReserved" }, ExpressionAttributeValues: { ":pending": "PENDING_QUOTE", ":awaiting": "AWAITING_PAYMENT", ":false": false, ":true": true, ":shipping": input.shippingCents, ":total": order.subtotalCents + input.shippingCents, ":quote": { amountCents: input.shippingCents, note: input.note, expiresAt: input.expiresAt, createdById: input.adminUserId, createdAt: timestamp }, ":updatedAt": timestamp } } });
    await this.transact(writes, input.idempotencyKey, "INSUFFICIENT_STOCK"); return this.required(order.id);
  }

  async changeStatus(input: { orderId: string; expectedStatus: OrderStatus; nextStatus: OrderStatus; adminUserId: string; idempotencyKey: string }) {
    if (await this.completed(input.idempotencyKey)) return this.required(input.orderId);
    const order = await this.required(input.orderId);
    if (order.status !== input.expectedStatus || !transitions[order.status]?.includes(input.nextStatus)) throw new Error("INVALID_TRANSITION");
    const timestamp = this.now().toISOString();
    const release = ["CANCELLED", "EXPIRED"].includes(input.nextStatus) && order.inventoryReserved;
    const writes: NonNullable<TransactWriteCommandInput["TransactItems"]> = [this.operation(input.idempotencyKey, "status", timestamp)];
    if (release) for (const item of order.items) {
      writes.push({ Update: { TableName: this.tables.inventory, Key: { productId: item.productId }, ConditionExpression: "#reserved >= :quantity", UpdateExpression: "SET #reserved = #reserved - :quantity, #available = #available + :quantity, #version = #version + :one, #updatedAt = :updatedAt", ExpressionAttributeNames: { "#reserved": "reserved", "#available": "available", "#version": "version", "#updatedAt": "updatedAt" }, ExpressionAttributeValues: { ":quantity": item.quantity, ":one": 1, ":updatedAt": timestamp } } });
      writes.push({ Put: { TableName: this.tables.movements, Item: { id: this.id(), productId: item.productId, createdAtId: `${timestamp}#${this.id()}`, type: "RELEASE", quantity: -item.quantity, idempotencyKey: `${input.idempotencyKey}:${item.productId}`, reference: order.number, createdAt: timestamp }, ConditionExpression: "attribute_not_exists(productId)" } });
    }
    writes.push({ Update: { TableName: this.tables.orders, Key: { id: orderKey(order.id) }, ConditionExpression: "#status = :expected", UpdateExpression: "SET #status = :next, #inventoryReserved = :reserved, updatedAt = :updatedAt", ExpressionAttributeNames: { "#status": "status", "#inventoryReserved": "inventoryReserved" }, ExpressionAttributeValues: { ":expected": input.expectedStatus, ":next": input.nextStatus, ":reserved": release ? false : order.inventoryReserved, ":updatedAt": timestamp } } });
    await this.transact(writes, input.idempotencyKey, "INVALID_TRANSITION"); return this.required(order.id);
  }

  async expireReservations(nowIso: string) {
    const candidates = await this.listByStatus("AWAITING_PAYMENT", 100); let expired = 0;
    for (const order of candidates.filter((value) => value.inventoryReserved && value.shippingQuote && value.shippingQuote.expiresAt < nowIso)) { await this.changeStatus({ orderId: order.id, expectedStatus: "AWAITING_PAYMENT", nextStatus: "EXPIRED", adminUserId: "system", idempotencyKey: `expire:${order.id}:${order.shippingQuote!.expiresAt}` }); expired++; }
    return expired;
  }

  private operation(idempotencyKey: string, kind: string, createdAt: string) { return { Put: { TableName: this.tables.operations, Item: { idempotencyKey, kind, createdAt }, ConditionExpression: "attribute_not_exists(idempotencyKey)" } }; }
  private async completed(idempotencyKey: string) { return Boolean((await this.client.send(new GetCommand({ TableName: this.tables.operations, Key: { idempotencyKey }, ConsistentRead: true }))).Item); }
  private async required(id: string) { const value = await this.getById(id); if (!value) throw new Error("ORDER_NOT_FOUND"); return value; }
  private async transact(writes: NonNullable<TransactWriteCommandInput["TransactItems"]>, key: string, errorCode: string) { try { await this.client.send(new TransactWriteCommand({ TransactItems: writes })); } catch (error) { if (error instanceof TransactionCanceledException && await this.completed(key)) return; if (error instanceof TransactionCanceledException) throw new Error(errorCode); throw error; } }
  private toOrder(item: Record<string, unknown>, id: string) { const stored = { ...item }; delete stored.entityType; delete stored.orderId; return { ...stored, id } as OrderRecord; }
}
