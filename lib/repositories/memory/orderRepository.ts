import type { OrderRecord } from "../../domain/types";
import type { GuestOrderRepository } from "../contracts";

const clone = (order: OrderRecord): OrderRecord => ({
  ...order,
  address: { ...order.address },
  items: order.items.map((item) => ({ ...item })),
  shippingQuote: order.shippingQuote ? { ...order.shippingQuote } : undefined,
});

export class MemoryGuestOrderRepository implements GuestOrderRepository {
  private readonly orders = new Map<string, OrderRecord>();
  private readonly numbers = new Map<string, string>();

  constructor(orders: OrderRecord[] = []) {
    for (const order of orders) {
      this.orders.set(order.id, clone(order));
      this.numbers.set(order.number, order.id);
    }
  }

  async create(order: OrderRecord) {
    if (this.orders.has(order.id) || this.numbers.has(order.number)) throw new Error("ORDER_ALREADY_EXISTS");
    this.orders.set(order.id, clone(order));
    this.numbers.set(order.number, order.id);
    return clone(order);
  }

  async getById(id: string) {
    const order = this.orders.get(id);
    return order ? clone(order) : null;
  }

  async getByNumber(number: string) {
    const id = this.numbers.get(number);
    return id ? this.getById(id) : null;
  }
}
