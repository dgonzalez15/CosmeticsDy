import { randomUUID } from "node:crypto";
import type { ReceiptStorage } from "../repositories/contracts";
import { hasReceiptSignature } from "../receiptValidation";

type Stored = { data: Uint8Array; mimeType: string; size: number };
export class MemoryReceiptStorage implements ReceiptStorage {
  private readonly pending = new Map<string, { mimeType: string; size: number }>();
  private readonly objects = new Map<string, Stored>();
  async createUpload(input: { paymentId: string; originalName: string; mimeType: string; size: number }) {
    const objectKey = `receipts/${input.paymentId}/${randomUUID()}`;
    this.pending.set(objectKey, { mimeType: input.mimeType, size: input.size });
    return { objectKey, uploadUrl: `/api/local-receipts?key=${encodeURIComponent(objectKey)}`, expiresInSeconds: 300 };
  }
  async put(objectKey: string, data: Uint8Array, mimeType: string) {
    const expected = this.pending.get(objectKey);
    if (!expected || expected.mimeType !== mimeType || expected.size !== data.byteLength) throw new Error("INVALID_UPLOAD");
    this.objects.set(objectKey, { data: new Uint8Array(data), mimeType, size: data.byteLength }); this.pending.delete(objectKey);
  }
  async createDownload(objectKey: string) { if (!this.objects.has(objectKey)) throw new Error("OBJECT_NOT_FOUND"); return { downloadUrl: `/api/local-receipts?key=${encodeURIComponent(objectKey)}`, expiresInSeconds: 300 }; }
  async verify(objectKey: string, expected: { mimeType: string; size: number }) { const value = this.objects.get(objectKey); return Boolean(value && value.mimeType === expected.mimeType && value.size === expected.size && hasReceiptSignature(value.mimeType, value.data)); }
  async delete(objectKey: string) { this.objects.delete(objectKey); this.pending.delete(objectKey); }
  get(objectKey: string) { const value = this.objects.get(objectKey); return value ? { ...value, data: new Uint8Array(value.data) } : null; }
}
