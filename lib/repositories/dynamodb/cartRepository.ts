import { DeleteCommand, DynamoDBDocumentClient, GetCommand, PutCommand, ScanCommand } from "@aws-sdk/lib-dynamodb";
import type { CartRecord } from "../../domain/types";
import type { CartRepository } from "../contracts";

export class DynamoCartRepository implements CartRepository {
  constructor(
    private readonly client: DynamoDBDocumentClient,
    private readonly tableName: string,
    private readonly nowEpoch: () => number = () => Math.floor(Date.now() / 1000),
  ) {}

  async getByTokenHash(tokenHash: string) {
    const result = await this.client.send(new GetCommand({ TableName: this.tableName, Key: { tokenHash }, ConsistentRead: true }));
    if (!result.Item || Number(result.Item.expiresAtEpoch) <= this.nowEpoch()) return null;
    return result.Item as CartRecord;
  }

  async put(cart: CartRecord) {
    await this.client.send(new PutCommand({ TableName: this.tableName, Item: cart }));
  }

  async deleteExpired(nowEpoch: number) {
    let deleted = 0;
    let ExclusiveStartKey: Record<string, unknown> | undefined;
    do {
      const result = await this.client.send(new ScanCommand({
        TableName: this.tableName,
        ProjectionExpression: "tokenHash",
        FilterExpression: "expiresAtEpoch <= :now",
        ExpressionAttributeValues: { ":now": nowEpoch },
        ExclusiveStartKey,
      }));
      for (const item of result.Items || []) {
        await this.client.send(new DeleteCommand({ TableName: this.tableName, Key: { tokenHash: item.tokenHash }, ConditionExpression: "expiresAtEpoch <= :now", ExpressionAttributeValues: { ":now": nowEpoch } }));
        deleted++;
      }
      ExclusiveStartKey = result.LastEvaluatedKey;
    } while (ExclusiveStartKey);
    return deleted;
  }
}
