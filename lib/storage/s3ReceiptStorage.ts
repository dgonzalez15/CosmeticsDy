import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "node:crypto";
import type { ReceiptStorage } from "../repositories/contracts";
import { hasReceiptSignature } from "../receiptValidation";

export class S3ReceiptStorage implements ReceiptStorage {
  constructor(private readonly client: S3Client, private readonly bucket: string) {}
  async createUpload(input: { paymentId: string; originalName: string; mimeType: string; size: number }) { const objectKey = `receipts/${input.paymentId}/${randomUUID()}`; const expiresInSeconds = 300; const uploadUrl = await getSignedUrl(this.client, new PutObjectCommand({ Bucket: this.bucket, Key: objectKey, ContentType: input.mimeType, ContentLength: input.size, ServerSideEncryption: "AES256" }), { expiresIn: expiresInSeconds }); return { objectKey, uploadUrl, expiresInSeconds }; }
  async createDownload(objectKey: string) { const expiresInSeconds = 300; return { downloadUrl: await getSignedUrl(this.client, new GetObjectCommand({ Bucket: this.bucket, Key: objectKey, ResponseContentDisposition: "inline" }), { expiresIn: expiresInSeconds }), expiresInSeconds }; }
  async verify(objectKey: string, expected: { mimeType: string; size: number }) { try { const result = await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: objectKey })); if (result.ContentType !== expected.mimeType || result.ContentLength !== expected.size) return false; const sample = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: objectKey, Range: "bytes=0-15" })); const bytes = await sample.Body?.transformToByteArray(); return bytes ? hasReceiptSignature(expected.mimeType, bytes) : false; } catch { return false; } }
  async delete(objectKey: string) { await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: objectKey })); }
}
