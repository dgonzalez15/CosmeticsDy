import type { PaymentRecord, ReceiptMetadata } from "../../domain/types";
import type { PaymentRepository } from "../contracts";
import { MemoryOrderRepository } from "./orderRepository";

const clone = (payment: PaymentRecord): PaymentRecord => ({ ...payment, receipt: payment.receipt ? { ...payment.receipt } : undefined });

export class MemoryPaymentRepository implements PaymentRepository {
  private readonly payments = new Map<string, PaymentRecord>();
  private readonly idempotency = new Map<string, string>();
  constructor(private readonly orders: MemoryOrderRepository) {}
  async get(id: string) { const value = this.payments.get(id); return value ? clone(value) : null; }
  async getByOrder(orderId: string) { return [...this.payments.values()].filter((payment) => payment.orderId === orderId).map(clone); }
  async createTransfer(payment: PaymentRecord) {
    const existingId = this.idempotency.get(payment.idempotencyKey);
    if (existingId) return clone(this.payments.get(existingId)!);
    this.payments.set(payment.id, clone(payment)); this.idempotency.set(payment.idempotencyKey, payment.id); return clone(payment);
  }
  async attachReceipt(paymentId: string, receipt: ReceiptMetadata) {
    const current = this.required(paymentId);
    if (!(["PENDING", "FAILED"] as const).includes(current.status as "PENDING" | "FAILED")) throw new Error("INVALID_PAYMENT");
    const updated: PaymentRecord = { ...current, status: "PENDING", receipt: { ...receipt }, updatedAt: new Date().toISOString() };
    this.payments.set(paymentId, updated); return clone(updated);
  }
  async rejectReceipt(paymentId: string, note: string, adminUserId: string) {
    void adminUserId;
    const current = this.required(paymentId);
    if (current.status !== "PENDING" || !current.receipt) throw new Error("INVALID_PAYMENT");
    const updated: PaymentRecord = { ...current, status: "FAILED", receipt: { ...current.receipt, reviewedAt: new Date().toISOString(), reviewNote: note }, updatedAt: new Date().toISOString() };
    this.payments.set(paymentId, updated); return clone(updated);
  }
  async approveTransfer(paymentId: string, adminUserId: string, idempotencyKey: string) {
    const current = this.required(paymentId);
    if (current.status === "SUCCEEDED") return clone(current);
    if (current.status !== "PENDING" || !current.receipt) throw new Error("INVALID_PAYMENT");
    await this.orders.completePayment(current.orderId, idempotencyKey);
    const updated: PaymentRecord = { ...current, status: "SUCCEEDED", receipt: { ...current.receipt, reviewedAt: new Date().toISOString(), reviewNote: `Aprobado por ${adminUserId}` }, updatedAt: new Date().toISOString() };
    this.payments.set(paymentId, updated); return clone(updated);
  }
  private required(id: string) { const value = this.payments.get(id); if (!value) throw new Error("PAYMENT_NOT_FOUND"); return value; }
}
