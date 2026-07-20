import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { DynamoOrderRepository } from "../../lib/repositories/dynamodb/orderRepository";

function required(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

export async function handler() {
  const client = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
    marshallOptions: { removeUndefinedValues: true },
  });
  const repository = new DynamoOrderRepository(client, {
    orders: required("DYNAMODB_ORDERS_TABLE"),
    inventory: required("DYNAMODB_INVENTORY_TABLE"),
    movements: required("DYNAMODB_INVENTORY_MOVEMENTS_TABLE"),
    operations: required("DYNAMODB_OPERATIONS_TABLE"),
  });
  const expired = await repository.expireReservations(new Date().toISOString());
  console.info(JSON.stringify({ event: "reservations.expired", expired }));
  return { expired };
}
