import { DynamoDBDocumentClient, PutCommand } from "@aws-sdk/lib-dynamodb";
import type { AuditRecord } from "../../domain/types";
import type { AuditRepository } from "../contracts";

export class DynamoAuditRepository implements AuditRepository {
  constructor(private readonly client: DynamoDBDocumentClient, private readonly tableName: string) {}
  async write(record: AuditRecord) { await this.client.send(new PutCommand({ TableName: this.tableName, Item: record, ConditionExpression: "attribute_not_exists(id)" })); }
}
