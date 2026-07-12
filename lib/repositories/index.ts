import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { randomBytes } from "node:crypto";
import { localInventory, localProducts } from "../data/localCatalog";
import type { AuditRepository, CartRepository, InventoryRepository, LoginAttemptRepository, OrderRepository, ProductRepository, SessionRepository } from "./contracts";
import { hashPassword } from "../password";
import { DynamoAuditRepository } from "./dynamodb/auditRepository";
import { DynamoCartRepository } from "./dynamodb/cartRepository";
import { DynamoInventoryRepository } from "./dynamodb/inventoryRepository";
import { DynamoProductRepository } from "./dynamodb/productRepository";
import { DynamoOrderRepository } from "./dynamodb/orderRepository";
import { DynamoLoginAttemptRepository, DynamoSessionRepository } from "./dynamodb/sessionRepository";
import { MemoryCartRepository } from "./memory/cartRepository";
import { MemoryInventoryRepository } from "./memory/inventoryRepository";
import { MemoryProductRepository } from "./memory/productRepository";
import { MemoryOrderRepository } from "./memory/orderRepository";
import { MemoryAuditRepository } from "./memory/auditRepository";
import { MemoryLoginAttemptRepository, MemorySessionRepository } from "./memory/sessionRepository";

export type DataProvider = "memory" | "dynamodb";
export type Repositories = { products: ProductRepository; inventory: InventoryRepository; carts: CartRepository; orders: OrderRepository; audits: AuditRepository; sessions: SessionRepository; loginAttempts: LoginAttemptRepository };

function required(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Falta la variable de entorno ${name} para DATA_PROVIDER=dynamodb`);
  return value;
}

function createMemoryRepositories(): Repositories {
  const inventory = new MemoryInventoryRepository(localInventory);
  const products = new MemoryProductRepository(localProducts, (balance) => inventory.initialize(balance));
  const email = (process.env.ADMIN_EMAIL || "admin@example.com").trim().toLowerCase();
  const password = process.env.ADMIN_BOOTSTRAP_PASSWORD || randomBytes(32).toString("base64url");
  const timestamp = new Date().toISOString();
  const sessions = new MemorySessionRepository([{ id: email, email, passwordHash: hashPassword(password), active: true, createdAt: timestamp, updatedAt: timestamp }]);
  return { products, inventory, carts: new MemoryCartRepository(), orders: new MemoryOrderRepository(inventory), audits: new MemoryAuditRepository(), sessions, loginAttempts: new MemoryLoginAttemptRepository() };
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
    sessions: new DynamoSessionRepository(client, required("DYNAMODB_ADMIN_USERS_TABLE"), required("DYNAMODB_ADMIN_SESSIONS_TABLE")),
    loginAttempts: new DynamoLoginAttemptRepository(client, required("DYNAMODB_LOGIN_ATTEMPTS_TABLE")),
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
