import { describe, expect, it } from "vitest";
import type { OrderRecord, PaymentRecord } from "../lib/domain/types";
import { MemoryInventoryRepository } from "../lib/repositories/memory/inventoryRepository";
import { MemoryOrderRepository } from "../lib/repositories/memory/orderRepository";
import { MemoryPaymentRepository } from "../lib/repositories/memory/paymentRepository";
import { MemoryReceiptStorage } from "../lib/storage/memoryReceiptStorage";

const timestamp = "2026-07-11T20:00:00.000Z";
const quotedOrder: OrderRecord = { id: "order-1", number: "DY-1", lookupTokenHash: "hash", status: "AWAITING_PAYMENT", customerName: "Cliente", customerEmail: "c@example.com", customerPhone: "0999999999", currency: "USD", subtotalCents: 2000, shippingCents: 300, totalCents: 2300, inventoryReserved: true, address: { province: "Pichincha", city: "Quito", line1: "Calle 12345" }, items: [{ id: "item-1", productId: "serum", productName: "Sérum", unitPriceCents: 2000, quantity: 2 }], shippingQuote: { amountCents: 300, expiresAt: "2026-07-13T20:00:00.000Z", createdById: "admin", createdAt: timestamp }, createdAt: timestamp, updatedAt: timestamp };
const payment: PaymentRecord = { id: "payment-1", orderId: "order-1", method: "BANK_TRANSFER", status: "PENDING", amountCents: 2300, idempotencyKey: "order:order-1:BANK_TRANSFER", createdAt: timestamp, updatedAt: timestamp };

describe("pagos por transferencia en memoria", () => {
  it("crea el pago de forma idempotente", async () => {
    const orders = new MemoryOrderRepository(new MemoryInventoryRepository(), [quotedOrder]);
    const repository = new MemoryPaymentRepository(orders);
    expect((await repository.createTransfer(payment)).id).toBe("payment-1");
    expect((await repository.createTransfer({ ...payment, id: "payment-2" })).id).toBe("payment-1");
    expect(await repository.getByOrder("order-1")).toHaveLength(1);
  });

  it("aprueba una transferencia, confirma la venta y no descuenta dos veces", async () => {
    const inventory = new MemoryInventoryRepository([{ productId: "serum", onHand: 10, reserved: 2, available: 8, reorderPoint: 2, version: 1, updatedAt: timestamp }]);
    const orders = new MemoryOrderRepository(inventory, [quotedOrder]);
    const repository = new MemoryPaymentRepository(orders);
    await repository.createTransfer(payment);
    await repository.attachReceipt("payment-1", { id: "receipt-1", objectKey: "receipts/payment-1/file", originalName: "pago.pdf", mimeType: "application/pdf", size: 5, uploadedAt: timestamp });
    await repository.approveTransfer("payment-1", "admin", "manual:payment-1");
    await repository.approveTransfer("payment-1", "admin", "manual:payment-1");
    expect(await repository.get("payment-1")).toMatchObject({ status: "SUCCEEDED" });
    expect(await orders.getById("order-1")).toMatchObject({ status: "PAID", inventoryReserved: false });
    expect(await inventory.get("serum")).toMatchObject({ onHand: 8, reserved: 0, available: 8, version: 2 });
  });

  it("rechaza un comprobante y permite reemplazarlo", async () => {
    const repository = new MemoryPaymentRepository(new MemoryOrderRepository(new MemoryInventoryRepository(), [quotedOrder]));
    await repository.createTransfer(payment);
    const receipt = { id: "receipt-1", objectKey: "receipts/payment-1/one", originalName: "uno.pdf", mimeType: "application/pdf", size: 5, uploadedAt: timestamp };
    await repository.attachReceipt("payment-1", receipt);
    expect(await repository.rejectReceipt("payment-1", "No es legible", "admin")).toMatchObject({ status: "FAILED", receipt: { reviewNote: "No es legible" } });
    expect(await repository.attachReceipt("payment-1", { ...receipt, id: "receipt-2", objectKey: "receipts/payment-1/two" })).toMatchObject({ status: "PENDING", receipt: { id: "receipt-2" } });
  });
});

describe("almacenamiento privado local", () => {
  it("solo confirma archivos cuyo contenido coincide con el tipo declarado", async () => {
    const storage = new MemoryReceiptStorage();
    const valid = new TextEncoder().encode("%PDF-");
    const upload = await storage.createUpload({ paymentId: "payment-1", originalName: "pago.pdf", mimeType: "application/pdf", size: valid.length });
    await storage.put(upload.objectKey, valid, "application/pdf");
    expect(await storage.verify(upload.objectKey, { mimeType: "application/pdf", size: valid.length })).toBe(true);

    const fake = new TextEncoder().encode("HELLO");
    const second = await storage.createUpload({ paymentId: "payment-1", originalName: "falso.pdf", mimeType: "application/pdf", size: fake.length });
    await storage.put(second.objectKey, fake, "application/pdf");
    expect(await storage.verify(second.objectKey, { mimeType: "application/pdf", size: fake.length })).toBe(false);
  });
});
