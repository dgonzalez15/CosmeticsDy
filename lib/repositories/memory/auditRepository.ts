import type { AuditRecord } from "../../domain/types";
import type { AuditRepository } from "../contracts";

export class MemoryAuditRepository implements AuditRepository {
  readonly records: AuditRecord[] = [];
  async write(record: AuditRecord) { this.records.push({ ...record, metadata: record.metadata ? { ...record.metadata } : undefined }); }
}
