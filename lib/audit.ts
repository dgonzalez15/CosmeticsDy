import { prisma } from "./prisma";
import type { Prisma } from "@prisma/client";

export async function audit(action: string, entityType: string, entityId?: string, adminUserId?: string, metadata?: Record<string, unknown>) {
  await prisma.auditLog.create({ data: { action, entityType, entityId, adminUserId, metadata: metadata ? JSON.parse(JSON.stringify(metadata)) as Prisma.InputJsonValue : undefined } });
}
