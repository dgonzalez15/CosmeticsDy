import { randomUUID } from "node:crypto";
import { DomainError } from "../../domain/errors";
import type { InventoryMovementRecord, InventoryRecord, MovementType } from "../../domain/types";
import type { InventoryRepository, StockMutationItem } from "../contracts";

const cloneBalance = (value: InventoryRecord): InventoryRecord => ({ ...value });
const cloneMovement = (value: InventoryMovementRecord): InventoryMovementRecord => ({ ...value });

function aggregate(items: StockMutationItem[]) {
  const result = new Map<string, number>();
  for (const item of items) {
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) throw new DomainError("INVALID_QUANTITY", "La cantidad debe ser un entero positivo", { productId: item.productId, quantity: item.quantity });
    result.set(item.productId, (result.get(item.productId) || 0) + item.quantity);
  }
  return [...result].map(([productId, quantity]) => ({ productId, quantity }));
}

export class MemoryInventoryRepository implements InventoryRepository {
  private readonly balances = new Map<string, InventoryRecord>();
  private readonly movements: InventoryMovementRecord[] = [];
  private readonly completedOperations = new Set<string>();

  constructor(initialBalances: InventoryRecord[] = [], private readonly now: () => Date = () => new Date()) {
    for (const balance of initialBalances) this.balances.set(balance.productId, { ...cloneBalance(balance), available: balance.onHand - balance.reserved });
  }

  async get(productId: string) {
    const value = this.balances.get(productId);
    return value ? cloneBalance(value) : null;
  }

  initialize(balance: InventoryRecord) {
    if (this.balances.has(balance.productId)) throw new DomainError("INVENTORY_ALREADY_EXISTS", "El inventario ya existe", { productId: balance.productId });
    this.balances.set(balance.productId, { ...cloneBalance(balance), available: balance.onHand - balance.reserved });
  }

  async listMovements(productId: string, limit = 100) {
    return this.movements.filter((movement) => movement.productId === productId).slice(-limit).reverse().map(cloneMovement);
  }

  async adjust(input: { productId: string; newOnHand: number; note: string; adminUserId: string; idempotencyKey: string }) {
    const current = this.required(input.productId);
    if (this.completedOperations.has(input.idempotencyKey)) return cloneBalance(current);
    if (!Number.isInteger(input.newOnHand) || input.newOnHand < 0) throw new DomainError("INVALID_QUANTITY", "La existencia debe ser un entero no negativo");
    if (input.newOnHand < current.reserved) throw new DomainError("STOCK_BELOW_RESERVED", "La existencia no puede ser menor que la reserva", { productId: input.productId, reserved: current.reserved });
    const quantity = input.newOnHand - current.onHand;
    const updated = this.update(current, { onHand: input.newOnHand, available: input.newOnHand - current.reserved });
    this.record(updated.productId, "ADJUSTMENT", quantity, input.idempotencyKey, undefined, input.note, input.adminUserId);
    this.completedOperations.add(input.idempotencyKey);
    return cloneBalance(updated);
  }

  async reserve(input: { items: StockMutationItem[]; reference: string; idempotencyKey: string }) {
    return this.mutate(input, "RESERVATION", (balance, quantity) => {
      if (balance.onHand - balance.reserved < quantity) throw new DomainError("INSUFFICIENT_STOCK", "Stock insuficiente", { productId: balance.productId, available: balance.onHand - balance.reserved, requested: quantity });
      return { reserved: balance.reserved + quantity, available: balance.available - quantity };
    });
  }

  async release(input: { items: StockMutationItem[]; reference: string; idempotencyKey: string }) {
    return this.mutate(input, "RELEASE", (balance, quantity) => {
      if (balance.reserved < quantity) throw new DomainError("INSUFFICIENT_RESERVATION", "Reserva insuficiente", { productId: balance.productId, reserved: balance.reserved, requested: quantity });
      return { reserved: balance.reserved - quantity, available: balance.available + quantity };
    }, -1);
  }

  async commitSale(input: { items: StockMutationItem[]; reference: string; idempotencyKey: string }) {
    return this.mutate(input, "SALE", (balance, quantity) => {
      if (balance.reserved < quantity || balance.onHand < quantity) throw new DomainError("INSUFFICIENT_RESERVATION", "No existe una reserva válida para completar la venta", { productId: balance.productId, reserved: balance.reserved, onHand: balance.onHand, requested: quantity });
      return { onHand: balance.onHand - quantity, reserved: balance.reserved - quantity };
    }, -1);
  }

  private required(productId: string) {
    const value = this.balances.get(productId);
    if (!value) throw new DomainError("INVENTORY_NOT_FOUND", "Inventario no encontrado", { productId });
    return value;
  }

  private async mutate(
    input: { items: StockMutationItem[]; reference: string; idempotencyKey: string },
    type: MovementType,
    calculate: (balance: InventoryRecord, quantity: number) => Partial<InventoryRecord>,
    movementSign = 1,
  ) {
    const items = aggregate(input.items);
    if (this.completedOperations.has(input.idempotencyKey)) return items.map((item) => cloneBalance(this.required(item.productId)));

    const planned = items.map((item) => {
      const current = this.required(item.productId);
      return { item, current, patch: calculate(current, item.quantity) };
    });

    const updated = planned.map(({ item, current, patch }) => {
      const balance = this.update(current, patch);
      this.record(item.productId, type, movementSign * item.quantity, `${input.idempotencyKey}:${item.productId}`, input.reference);
      return cloneBalance(balance);
    });
    this.completedOperations.add(input.idempotencyKey);
    return updated;
  }

  private update(current: InventoryRecord, patch: Partial<InventoryRecord>) {
    const updated = { ...current, ...patch, version: current.version + 1, updatedAt: this.now().toISOString() };
    this.balances.set(current.productId, updated);
    return updated;
  }

  private record(productId: string, type: MovementType, quantity: number, idempotencyKey: string, reference?: string, note?: string, adminUserId?: string) {
    this.movements.push({ id: randomUUID(), productId, type, quantity, idempotencyKey, reference, note, adminUserId, createdAt: this.now().toISOString() });
  }
}
