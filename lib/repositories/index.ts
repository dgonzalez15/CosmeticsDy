import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { localInventory, localProducts } from "../data/localCatalog";
import type { AuditRepository, CartRepository, InventoryRepository, OrderRepository, ProductRepository } from "./contracts";
import { DynamoAuditRepository } from "./dynamodb/auditRepository";
import { DynamoCartRepository } from "./dynamodb/cartRepository";
import { DynamoInventoryRepository } from "./dynamodb/inventoryRepository";
import { DynamoProductRepository } from "./dynamodb/productRepository";
import { DynamoOrderRepository } from "./dynamodb/orderRepository";
import { MemoryCartRepository } from "./memory/cartRepository";
import { MemoryInventoryRepository } from "./memory/inventoryRepository";
import { MemoryProductRepository } from "./memory/productRepository";
import { MemoryOrderRepository } from "./memory/orderRepository";
import { MemoryAuditRepository } from "./memory/auditRepository";

export type DataProvider = "memory" | "dynamodb";
export type Repositories = { products: ProductRepository; inventory: InventoryRepository; carts: CartRepository; orders: OrderRepository; audits: AuditRepository };

function required(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Falta la variable de entorno ${name} para DATA_PROVIDER=dynamodb`);
  return value;
}

function createMemoryRepositories(): Repositories {
  const inventory = new MemoryInventoryRepository(localInventory);
  const products = new MemoryProductRepository(localProducts, (balance) => inventory.initialize(balance));
  return { products, inventory, carts: new MemoryCartRepository(), orders: new MemoryOrderRepository(inventory), audits: new MemoryAuditRepository() };
}

function createDynamoRepositories(): Repositories {
  const client = DynamoDBDocumentClient.from(new DynamoDBClient({ region: process.env.AWS_REGION || "us-east-1" }), {
    marshallOptions: { removeUndefinedValues: true },
  });
  const inventoryTable = required("DYNAMODB_INVENTORY_TABLE");
  return {
    products: new DynamoProductRepository(client, { products: required("DYNAMODB_PRODUCTS_TABLE"), inventory: inventoryTable }),
    inventory: new DynamoInventoryRepository(client, { inventory: inventoryTable, movements: required("DYNAMODB_INVENTORY_MOVEMENTS_TABLE"), operations: required("DYNAMODB_OPERATIONS_TABLE") }),
    carts: new DynamoCartRepository(client, required("DYNAMODB_CARTS_TABLE")),
    orders: new DynamoOrderRepository(client, { orders: required("DYNAMODB_ORDERS_TABLE"), inventory: inventoryTable, movements: required("DYNAMODB_INVENTORY_MOVEMENTS_TABLE"), operations: required("DYNAMODB_OPERATIONS_TABLE") }),
    audits: new DynamoAuditRepository(client, required("DYNAMODB_AUDIT_LOGS_TABLE")),
  };
}

function createRepositories() {
  const provider = (process.env.DATA_PROVIDER || "memory") as DataProvider;
  if (provider === "memory") return createMemoryRepositories();
  if (provider === "dynamodb") return createDynamoRepositories();
  throw new Error(`DATA_PROVIDER no soportado: ${provider}`);
}

const globalRepositories = globalThis as typeof globalThis & { dyRepositories?: Repositories };
export const repositories = globalRepositories.dyRepositories ?? createRepositories();
if (process.env.NODE_ENV !== "production") globalRepositories.dyRepositories = repositories;
