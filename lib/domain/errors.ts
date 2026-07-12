export type DomainErrorCode = "INVALID_QUANTITY" | "INVENTORY_NOT_FOUND" | "INVENTORY_ALREADY_EXISTS" | "INSUFFICIENT_STOCK" | "INSUFFICIENT_RESERVATION" | "STOCK_BELOW_RESERVED";

export class DomainError extends Error {
  constructor(public readonly code: DomainErrorCode, message: string, public readonly details?: Record<string, unknown>) {
    super(message);
    this.name = "DomainError";
  }
}
