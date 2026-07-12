import {
  DynamoDBDocumentClient,
  GetCommand,
  ScanCommand,
  TransactWriteCommand,
  type TransactWriteCommandInput,
} from "@aws-sdk/lib-dynamodb";
import type { InventoryRecord, ProductRecord } from "../../domain/types";
import type { ProductRepository } from "../contracts";

export type ProductTableNames = { products: string; inventory: string };
const productKey = (id: string) => `PRODUCT#${id}`;
const slugKey = (slug: string) => `SLUG#${slug}`;

export class DynamoProductRepository implements ProductRepository {
  constructor(private readonly client: DynamoDBDocumentClient, private readonly tables: ProductTableNames) {}

  async list(includeInactive = false) {
    const products: ProductRecord[] = [];
    let ExclusiveStartKey: Record<string, unknown> | undefined;
    do {
      const result = await this.client.send(new ScanCommand({
        TableName: this.tables.products,
        FilterExpression: includeInactive ? "#entityType = :product" : "#entityType = :product AND #active = :active",
        ExpressionAttributeNames: { "#entityType": "entityType", ...(includeInactive ? {} : { "#active": "active" }) },
        ExpressionAttributeValues: { ":product": "PRODUCT", ...(includeInactive ? {} : { ":active": true }) },
        ExclusiveStartKey,
      }));
      products.push(...(result.Items || []).map((item) => this.toProduct(item)));
      ExclusiveStartKey = result.LastEvaluatedKey;
    } while (ExclusiveStartKey);
    return products.sort((left, right) => left.name.localeCompare(right.name));
  }

  async getById(id: string) {
    const result = await this.client.send(new GetCommand({ TableName: this.tables.products, Key: { id: productKey(id) }, ConsistentRead: true }));
    return result.Item ? this.toProduct(result.Item) : null;
  }

  async getBySlug(slug: string) {
    const lock = await this.client.send(new GetCommand({ TableName: this.tables.products, Key: { id: slugKey(slug) }, ConsistentRead: true }));
    return typeof lock.Item?.productId === "string" ? this.getById(lock.Item.productId) : null;
  }

  async create(product: ProductRecord, inventory: InventoryRecord) {
    await this.client.send(new TransactWriteCommand({ TransactItems: [
      { Put: { TableName: this.tables.products, Item: { ...product, id: productKey(product.id), productId: product.id, entityType: "PRODUCT" }, ConditionExpression: "attribute_not_exists(id)" } },
      { Put: { TableName: this.tables.products, Item: { id: slugKey(product.slug), productId: product.id, entityType: "SLUG" }, ConditionExpression: "attribute_not_exists(id)" } },
      { Put: { TableName: this.tables.inventory, Item: inventory, ConditionExpression: "attribute_not_exists(productId)" } },
    ] }));
    return { ...product };
  }

  async update(id: string, patch: Partial<Omit<ProductRecord, "id" | "createdAt">>) {
    const current = await this.getById(id);
    if (!current) return null;
    const definedPatch = Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined));
    const updated: ProductRecord = { ...current, ...definedPatch, id: current.id, createdAt: current.createdAt } as ProductRecord;
    const writes: NonNullable<TransactWriteCommandInput["TransactItems"]> = [
      { Put: { TableName: this.tables.products, Item: { ...updated, id: productKey(id), productId: id, entityType: "PRODUCT" }, ConditionExpression: "attribute_exists(id)" } },
    ];
    if (updated.slug !== current.slug) {
      writes.push(
        { Put: { TableName: this.tables.products, Item: { id: slugKey(updated.slug), productId: id, entityType: "SLUG" }, ConditionExpression: "attribute_not_exists(id)" } },
        { Delete: { TableName: this.tables.products, Key: { id: slugKey(current.slug) }, ConditionExpression: "productId = :productId", ExpressionAttributeValues: { ":productId": id } } },
      );
    }
    await this.client.send(new TransactWriteCommand({ TransactItems: writes }));
    return updated;
  }

  private toProduct(item: Record<string, unknown>): ProductRecord {
    const stored = { ...item };
    const productId = stored.productId;
    delete stored.entityType;
    delete stored.productId;
    return { ...stored, id: String(productId) } as ProductRecord;
  }
}
