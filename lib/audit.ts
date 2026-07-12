import { randomUUID } from "node:crypto";
import { repositories } from "./repositories";

export async function audit(action: string, entityType: string, entityId?: string, adminUserId?: string, metadata?: Record<string, unknown>) {
  await repositories.audits.write({ id: randomUUID(), action, entityType, entityId, adminUserId, metadata, createdAt: new Date().toISOString() });
}
