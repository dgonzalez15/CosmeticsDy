import type { OrderRecord, OrderStatus } from "../../domain/types";
import type { InventoryRepository, OrderRepository } from "../contracts";

const clone = (order: OrderRecord): OrderRecord => ({ ...order, address: { ...order.address }, items: order.items.map((item) => ({ ...item })), shippingQuote: order.shippingQuote ? { ...order.shippingQuote } : undefined });
const transitions: Partial<Record<OrderStatus, OrderStatus[]>> = {
  PENDING_QUOTE: ["CANCELLED"], AWAITING_PAYMENT: ["CANCELLED", "EXPIRED"], PAID: ["PROCESSING"], PROCESSING: ["SHIPPED"], SHIPPED: ["COMPLETED"],
};

export class MemoryOrderRepository implements OrderRepository {
  private readonly orders = new Map<string, OrderRecord>();
  private readonly numbers = new Map<string, string>();
  private readonly operations = new Set<string>();

  constructor(private readonly inventory: InventoryRepository, orders: OrderRecord[] = []) {
    for (const order of orders) { this.orders.set(order.id, clone(order)); this.numbers.set(order.number, order.id); }
  }

  async create(order: OrderRecord) {
    if (this.orders.has(order.id) || this.numbers.has(order.number)) throw new Error("ORDER_ALREADY_EXISTS");
    this.orders.set(order.id, clone(order)); this.numbers.set(order.number, order.id); return clone(order);
  }

  async getById(id: string) { const value = this.orders.get(id); return value ? clone(value) : null; }
  async getByNumber(number: string) { const id = this.numbers.get(number); return id ? this.getById(id) : null; }

  async listByStatus(status?: OrderStatus, limit = 100) {
    return [...this.orders.values()].filter((order) => !status || order.status === status).sort((left, right) => right.createdAt.localeCompare(left.createdAt)).slice(0, limit).map(clone);
  }

  async quoteAndReserve(input: { orderId: string; shippingCents: number; note?: string; expiresAt: string; adminUserId: string; idempotencyKey: string }) {
    const current = this.required(input.orderId);
    if (this.operations.has(input.idempotencyKey)) return clone(current);
    if (current.status !== "PENDING_QUOTE" || current.inventoryReserved) throw new Error("INVALID_ORDER");
    await this.inventory.reserve({ items: current.items, reference: current.number, idempotencyKey: `inventory:${input.idempotencyKey}` });
    const now = new Date().toISOString();
    const updated: OrderRecord = { ...current, status: "AWAITING_PAYMENT", inventoryReserved: true, shippingCents: input.shippingCents, totalCents: current.subtotalCents + input.shippingCents, shippingQuote: { amountCents: input.shippingCents, note: input.note, expiresAt: input.expiresAt, createdById: input.adminUserId, createdAt: now }, updatedAt: now };
    this.orders.set(updated.id, updated); this.operations.add(input.idempotencyKey); return clone(updated);
  }

  async changeStatus(input: { orderId: string; expectedStatus: OrderStatus; nextStatus: OrderStatus; adminUserId: string; idempotencyKey: string }) {
    const current = this.required(input.orderId);
    if (this.operations.has(input.idempotencyKey)) return clone(current);
    if (current.status !== input.expectedStatus || !transitions[current.status]?.includes(input.nextStatus)) throw new Error("INVALID_TRANSITION");
    if (["CANCELLED", "EXPIRED"].includes(input.nextStatus) && current.inventoryReserved) await this.inventory.release({ items: current.items, reference: current.number, idempotencyKey: `inventory:${input.idempotencyKey}` });
    const updated = { ...current, status: input.nextStatus, inventoryReserved: ["CANCELLED", "EXPIRED"].includes(input.nextStatus) ? false : current.inventoryReserved, updatedAt: new Date().toISOString() };
    this.orders.set(updated.id, updated); this.operations.add(input.idempotencyKey); return clone(updated);
  }

  async expireReservations(nowIso: string) {
    const expired = [...this.orders.values()].filter((order) => order.status === "AWAITING_PAYMENT" && order.inventoryReserved && order.shippingQuote && order.shippingQuote.expiresAt < nowIso);
    for (const order of expired) await this.changeStatus({ orderId: order.id, expectedStatus: "AWAITING_PAYMENT", nextStatus: "EXPIRED", adminUserId: "system", idempotencyKey: `expire:${order.id}:${order.shippingQuote!.expiresAt}` });
    return expired.length;
  }

  async completePayment(orderId: string, idempotencyKey: string) {
    const current = this.required(orderId);
    if (this.operations.has(idempotencyKey)) return clone(current);
    if (current.status !== "AWAITING_PAYMENT" || !current.inventoryReserved) throw new Error("INVALID_ORDER");
    await this.inventory.commitSale({ items: current.items, reference: current.number, idempotencyKey: `inventory:${idempotencyKey}` });
    const updated = { ...current, status: "PAID" as const, inventoryReserved: false, updatedAt: new Date().toISOString() };
    this.orders.set(orderId, updated); this.operations.add(idempotencyKey); return clone(updated);
  }

  private required(id: string) { const order = this.orders.get(id); if (!order) throw new Error("ORDER_NOT_FOUND"); return order; }
}
