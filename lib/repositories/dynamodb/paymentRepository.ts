import { randomUUID } from "node:crypto";
import { TransactionCanceledException } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, ScanCommand, TransactWriteCommand, UpdateCommand, type TransactWriteCommandInput } from "@aws-sdk/lib-dynamodb";
import type { OrderRecord, PaymentRecord, ReceiptMetadata } from "../../domain/types";
import type { PaymentRepository } from "../contracts";

const paymentKey = (id: string) => `PAYMENT#${id}`;
const idempotencyKey = (id: string) => `IDEMPOTENCY#${id}`;
const orderKey = (id: string) => `ORDER#${id}`;
export type PaymentTableNames = { payments: string; events: string; orders: string; inventory: string; movements: string; operations: string };

export class DynamoPaymentRepository implements PaymentRepository {
  constructor(private readonly client: DynamoDBDocumentClient, private readonly tables: PaymentTableNames, private readonly now: () => Date = () => new Date(), private readonly id: () => string = randomUUID) {}
  async get(id: string) { const result = await this.client.send(new GetCommand({ TableName: this.tables.payments, Key: { id: paymentKey(id) }, ConsistentRead: true })); return result.Item ? this.toPayment(result.Item, id) : null; }
  async getByOrder(orderId: string) { const result = await this.client.send(new ScanCommand({ TableName: this.tables.payments, FilterExpression: "#entityType = :payment AND orderId = :orderId", ExpressionAttributeNames: { "#entityType": "entityType" }, ExpressionAttributeValues: { ":payment": "PAYMENT", ":orderId": orderId } })); return (result.Items || []).map((item) => this.toPayment(item, String(item.paymentId))); }
  async createTransfer(payment: PaymentRecord) {
    const lock = await this.client.send(new GetCommand({ TableName: this.tables.payments, Key: { id: idempotencyKey(payment.idempotencyKey) }, ConsistentRead: true }));
    if (typeof lock.Item?.paymentId === "string") return this.required(lock.Item.paymentId);
    try { await this.client.send(new TransactWriteCommand({ TransactItems: [
      { Put: { TableName: this.tables.payments, Item: { ...payment, id: paymentKey(payment.id), paymentId: payment.id, entityType: "PAYMENT" }, ConditionExpression: "attribute_not_exists(id)" } },
      { Put: { TableName: this.tables.payments, Item: { id: idempotencyKey(payment.idempotencyKey), paymentId: payment.id, entityType: "IDEMPOTENCY" }, ConditionExpression: "attribute_not_exists(id)" } },
    ] })); } catch (error) { if (error instanceof TransactionCanceledException) { const duplicate = await this.client.send(new GetCommand({ TableName: this.tables.payments, Key: { id: idempotencyKey(payment.idempotencyKey) }, ConsistentRead: true })); if (typeof duplicate.Item?.paymentId === "string") return this.required(duplicate.Item.paymentId); } throw error; }
    return payment;
  }
  async attachReceipt(paymentId: string, receipt: ReceiptMetadata) { const result = await this.client.send(new UpdateCommand({ TableName: this.tables.payments, Key: { id: paymentKey(paymentId) }, ConditionExpression: "#status IN (:pending, :failed)", UpdateExpression: "SET receipt = :receipt, #status = :pending, updatedAt = :updatedAt", ExpressionAttributeNames: { "#status": "status" }, ExpressionAttributeValues: { ":pending": "PENDING", ":failed": "FAILED", ":receipt": receipt, ":updatedAt": this.now().toISOString() }, ReturnValues: "ALL_NEW" })); return this.toPayment(result.Attributes!, paymentId); }
  async rejectReceipt(paymentId: string, note: string, adminUserId: string) { const current = await this.required(paymentId); if (current.status !== "PENDING" || !current.receipt) throw new Error("INVALID_PAYMENT"); const receipt = { ...current.receipt, reviewedAt: this.now().toISOString(), reviewNote: note }; const result = await this.client.send(new UpdateCommand({ TableName: this.tables.payments, Key: { id: paymentKey(paymentId) }, ConditionExpression: "#status = :pending AND attribute_exists(receipt)", UpdateExpression: "SET #status = :failed, receipt = :receipt, updatedAt = :updatedAt, reviewedBy = :admin", ExpressionAttributeNames: { "#status": "status" }, ExpressionAttributeValues: { ":pending": "PENDING", ":failed": "FAILED", ":receipt": receipt, ":updatedAt": this.now().toISOString(), ":admin": adminUserId }, ReturnValues: "ALL_NEW" })); return this.toPayment(result.Attributes!, paymentId); }
  async approveTransfer(paymentId: string, adminUserId: string, operationKey: string) {
    if (await this.completed(operationKey)) return this.required(paymentId);
    const payment = await this.required(paymentId); if (payment.status === "SUCCEEDED") return payment; if (payment.status !== "PENDING" || !payment.receipt) throw new Error("INVALID_PAYMENT");
    const order = await this.requiredOrder(payment.orderId); if (order.status !== "AWAITING_PAYMENT" || !order.inventoryReserved) throw new Error("INVALID_ORDER");
    const timestamp = this.now().toISOString(); const writes: NonNullable<TransactWriteCommandInput["TransactItems"]> = [
      { Put: { TableName: this.tables.operations, Item: { idempotencyKey: operationKey, kind: "payment", createdAt: timestamp }, ConditionExpression: "attribute_not_exists(idempotencyKey)" } },
      { Put: { TableName: this.tables.events, Item: { id: operationKey, paymentId, eventType: "BANK_TRANSFER_APPROVED", payload: { approvedBy: adminUserId }, createdAt: timestamp }, ConditionExpression: "attribute_not_exists(id)" } },
    ];
    for (const item of order.items) { writes.push(
      { Update: { TableName: this.tables.inventory, Key: { productId: item.productId }, ConditionExpression: "#reserved >= :quantity AND #onHand >= :quantity", UpdateExpression: "SET #onHand = #onHand - :quantity, #reserved = #reserved - :quantity, #version = #version + :one, #updatedAt = :updatedAt", ExpressionAttributeNames: { "#onHand": "onHand", "#reserved": "reserved", "#version": "version", "#updatedAt": "updatedAt" }, ExpressionAttributeValues: { ":quantity": item.quantity, ":one": 1, ":updatedAt": timestamp } } },
      { Put: { TableName: this.tables.movements, Item: { id: this.id(), productId: item.productId, createdAtId: `${timestamp}#${this.id()}`, type: "SALE", quantity: -item.quantity, idempotencyKey: `${operationKey}:${item.productId}`, reference: order.number, createdAt: timestamp }, ConditionExpression: "attribute_not_exists(productId)" } },
    ); }
    writes.push(
      { Update: { TableName: this.tables.orders, Key: { id: orderKey(order.id) }, ConditionExpression: "#status = :awaiting AND inventoryReserved = :true", UpdateExpression: "SET #status = :paid, inventoryReserved = :false, updatedAt = :updatedAt", ExpressionAttributeNames: { "#status": "status" }, ExpressionAttributeValues: { ":awaiting": "AWAITING_PAYMENT", ":paid": "PAID", ":true": true, ":false": false, ":updatedAt": timestamp } } },
      { Update: { TableName: this.tables.payments, Key: { id: paymentKey(paymentId) }, ConditionExpression: "#status = :pending AND attribute_exists(receipt)", UpdateExpression: "SET #status = :succeeded, receipt.reviewedAt = :updatedAt, receipt.reviewNote = :note, updatedAt = :updatedAt", ExpressionAttributeNames: { "#status": "status" }, ExpressionAttributeValues: { ":pending": "PENDING", ":succeeded": "SUCCEEDED", ":updatedAt": timestamp, ":note": `Aprobado por ${adminUserId}` } } },
    );
    try { await this.client.send(new TransactWriteCommand({ TransactItems: writes })); } catch (error) { if (error instanceof TransactionCanceledException && await this.completed(operationKey)) return this.required(paymentId); if (error instanceof TransactionCanceledException) throw new Error("PAYMENT_APPROVAL_FAILED"); throw error; }
    return this.required(paymentId);
  }
  private async required(id: string) { const value = await this.get(id); if (!value) throw new Error("PAYMENT_NOT_FOUND"); return value; }
  private async requiredOrder(id: string) { const result = await this.client.send(new GetCommand({ TableName: this.tables.orders, Key: { id: orderKey(id) }, ConsistentRead: true })); if (!result.Item) throw new Error("ORDER_NOT_FOUND"); const value = { ...result.Item }; delete value.entityType; delete value.orderId; return { ...value, id } as OrderRecord; }
  private async completed(key: string) { return Boolean((await this.client.send(new GetCommand({ TableName: this.tables.operations, Key: { idempotencyKey: key }, ConsistentRead: true }))).Item); }
  private toPayment(item: Record<string, unknown>, id: string) { const value = { ...item }; delete value.entityType; delete value.paymentId; return { ...value, id } as PaymentRecord; }
}
