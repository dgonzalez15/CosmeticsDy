import { DynamoDBDocumentClient, GetCommand, TransactWriteCommand } from "@aws-sdk/lib-dynamodb";
import type { OrderRecord } from "../../domain/types";
import type { GuestOrderRepository } from "../contracts";

const orderKey = (id: string) => `ORDER#${id}`;
const numberKey = (number: string) => `NUMBER#${number}`;

export class DynamoGuestOrderRepository implements GuestOrderRepository {
  constructor(private readonly client: DynamoDBDocumentClient, private readonly tableName: string) {}

  async create(order: OrderRecord) {
    await this.client.send(new TransactWriteCommand({ TransactItems: [
      { Put: { TableName: this.tableName, Item: { ...order, id: orderKey(order.id), orderId: order.id, entityType: "ORDER" }, ConditionExpression: "attribute_not_exists(id)" } },
      { Put: { TableName: this.tableName, Item: { id: numberKey(order.number), orderId: order.id, entityType: "ORDER_NUMBER" }, ConditionExpression: "attribute_not_exists(id)" } },
    ] }));
    return { ...order };
  }

  async getById(id: string) {
    const result = await this.client.send(new GetCommand({ TableName: this.tableName, Key: { id: orderKey(id) }, ConsistentRead: true }));
    if (!result.Item) return null;
    const stored = { ...result.Item };
    delete stored.entityType;
    delete stored.orderId;
    return { ...stored, id } as OrderRecord;
  }

  async getByNumber(number: string) {
    const lock = await this.client.send(new GetCommand({ TableName: this.tableName, Key: { id: numberKey(number) }, ConsistentRead: true }));
    return typeof lock.Item?.orderId === "string" ? this.getById(lock.Item.orderId) : null;
  }
}
