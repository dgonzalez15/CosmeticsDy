import type {
  AdminSessionRecord,
  AdminUserRecord,
  AuditRecord,
  CartRecord,
  InventoryMovementRecord,
  InventoryRecord,
  LoginAttemptRecord,
  OrderRecord,
  OrderStatus,
  PaymentRecord,
  ProductRecord,
  ReceiptMetadata,
} from "../domain/types";

export interface ProductRepository {
  list(includeInactive?: boolean): Promise<ProductRecord[]>;
  getById(id: string): Promise<ProductRecord | null>;
  getBySlug(slug: string): Promise<ProductRecord | null>;
  create(product: ProductRecord, inventory: InventoryRecord): Promise<ProductRecord>;
  update(id: string, patch: Partial<Omit<ProductRecord, "id" | "createdAt">>): Promise<ProductRecord | null>;
}

export interface InventoryRepository {
  get(productId: string): Promise<InventoryRecord | null>;
  listMovements(productId: string, limit?: number): Promise<InventoryMovementRecord[]>;
  adjust(input: { productId: string; newOnHand: number; note: string; adminUserId: string; idempotencyKey: string }): Promise<InventoryRecord>;
  reserve(input: { items: StockMutationItem[]; reference: string; idempotencyKey: string }): Promise<InventoryRecord[]>;
  release(input: { items: StockMutationItem[]; reference: string; idempotencyKey: string }): Promise<InventoryRecord[]>;
  commitSale(input: { items: StockMutationItem[]; reference: string; idempotencyKey: string }): Promise<InventoryRecord[]>;
}

export type StockMutationItem = { productId: string; quantity: number };

export interface CartRepository {
  getByTokenHash(tokenHash: string): Promise<CartRecord | null>;
  put(cart: CartRecord): Promise<void>;
  deleteExpired(nowEpoch: number): Promise<number>;
}

export interface GuestOrderRepository {
  create(order: OrderRecord): Promise<OrderRecord>;
  getById(id: string): Promise<OrderRecord | null>;
  getByNumber(number: string): Promise<OrderRecord | null>;
}

export interface OrderRepository extends GuestOrderRepository {
  create(order: OrderRecord): Promise<OrderRecord>;
  getById(id: string): Promise<OrderRecord | null>;
  getByNumber(number: string): Promise<OrderRecord | null>;
  listByStatus(status?: OrderStatus, limit?: number): Promise<OrderRecord[]>;
  quoteAndReserve(input: { orderId: string; shippingCents: number; note?: string; expiresAt: string; adminUserId: string; idempotencyKey: string }): Promise<OrderRecord>;
  changeStatus(input: { orderId: string; expectedStatus: OrderStatus; nextStatus: OrderStatus; adminUserId: string; idempotencyKey: string }): Promise<OrderRecord>;
  expireReservations(nowIso: string): Promise<number>;
}

export interface PaymentRepository {
  get(id: string): Promise<PaymentRecord | null>;
  getByOrder(orderId: string): Promise<PaymentRecord[]>;
  createTransfer(payment: PaymentRecord): Promise<PaymentRecord>;
  attachReceipt(paymentId: string, receipt: ReceiptMetadata): Promise<PaymentRecord>;
  rejectReceipt(paymentId: string, note: string, adminUserId: string): Promise<PaymentRecord>;
  approveTransfer(paymentId: string, adminUserId: string, idempotencyKey: string): Promise<PaymentRecord>;
}

export interface SessionRepository {
  getUserByEmail(email: string): Promise<AdminUserRecord | null>;
  getUserById(id: string): Promise<AdminUserRecord | null>;
  getSession(tokenHash: string): Promise<AdminSessionRecord | null>;
  putSession(session: AdminSessionRecord): Promise<void>;
  revokeSession(tokenHash: string, revokedAt: string): Promise<void>;
}

export interface LoginAttemptRepository {
  get(identifierHash: string): Promise<LoginAttemptRecord | null>;
  put(record: LoginAttemptRecord): Promise<void>;
  delete(identifierHash: string): Promise<void>;
}

export interface AuditRepository {
  write(record: AuditRecord): Promise<void>;
}

export interface ReceiptStorage {
  createUpload(input: { paymentId: string; originalName: string; mimeType: string; size: number }): Promise<{ objectKey: string; uploadUrl: string; expiresInSeconds: number }>;
  createDownload(objectKey: string): Promise<{ downloadUrl: string; expiresInSeconds: number }>;
  verify(objectKey: string, expected: { mimeType: string; size: number }): Promise<boolean>;
  delete(objectKey: string): Promise<void>;
}
