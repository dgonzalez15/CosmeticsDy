import type { CartRecord } from "../../domain/types";
import type { CartRepository } from "../contracts";

const clone = (cart: CartRecord): CartRecord => ({ ...cart, items: cart.items.map((item) => ({ ...item })) });

export class MemoryCartRepository implements CartRepository {
  private readonly carts = new Map<string, CartRecord>();

  constructor(carts: CartRecord[] = [], private readonly nowEpoch: () => number = () => Math.floor(Date.now() / 1000)) {
    for (const cart of carts) this.carts.set(cart.tokenHash, clone(cart));
  }

  async getByTokenHash(tokenHash: string) {
    const cart = this.carts.get(tokenHash);
    if (!cart || cart.expiresAtEpoch <= this.nowEpoch()) return null;
    return clone(cart);
  }

  async put(cart: CartRecord) {
    this.carts.set(cart.tokenHash, clone(cart));
  }

  async deleteExpired(nowEpoch: number) {
    let deleted = 0;
    for (const [tokenHash, cart] of this.carts) {
      if (cart.expiresAtEpoch <= nowEpoch) {
        this.carts.delete(tokenHash);
        deleted++;
      }
    }
    return deleted;
  }
}
