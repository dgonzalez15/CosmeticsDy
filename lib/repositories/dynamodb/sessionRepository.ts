import { DynamoDBDocumentClient, DeleteCommand, GetCommand, PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import type { AdminSessionRecord, AdminUserRecord, LoginAttemptRecord } from "../../domain/types";
import type { LoginAttemptRepository, SessionRepository } from "../contracts";

export class DynamoSessionRepository implements SessionRepository {
  constructor(private readonly client: DynamoDBDocumentClient, private readonly usersTable: string, private readonly sessionsTable: string) {}
  async getUserByEmail(email: string) { const result = await this.client.send(new GetCommand({ TableName: this.usersTable, Key: { email: email.toLowerCase() }, ConsistentRead: true })); return result.Item ? result.Item as AdminUserRecord : null; }
  async getUserById(id: string) { return this.getUserByEmail(id); }
  async getSession(tokenHash: string) { const result = await this.client.send(new GetCommand({ TableName: this.sessionsTable, Key: { tokenHash }, ConsistentRead: true })); return result.Item ? result.Item as AdminSessionRecord : null; }
  async putSession(session: AdminSessionRecord) { await this.client.send(new PutCommand({ TableName: this.sessionsTable, Item: session, ConditionExpression: "attribute_not_exists(tokenHash)" })); }
  async revokeSession(tokenHash: string, revokedAt: string) { await this.client.send(new UpdateCommand({ TableName: this.sessionsTable, Key: { tokenHash }, UpdateExpression: "SET revokedAt = :revokedAt", ExpressionAttributeValues: { ":revokedAt": revokedAt } })); }
}

export class DynamoLoginAttemptRepository implements LoginAttemptRepository {
  constructor(private readonly client: DynamoDBDocumentClient, private readonly tableName: string) {}
  async get(identifierHash: string) { const result = await this.client.send(new GetCommand({ TableName: this.tableName, Key: { identifierHash }, ConsistentRead: true })); return result.Item ? result.Item as LoginAttemptRecord : null; }
  async put(record: LoginAttemptRecord) { await this.client.send(new PutCommand({ TableName: this.tableName, Item: record })); }
  async delete(identifierHash: string) { await this.client.send(new DeleteCommand({ TableName: this.tableName, Key: { identifierHash } })); }
}
