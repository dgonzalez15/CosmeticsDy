export type ProductRecord = {
  id: string;
  slug: string;
  name: string;
  description: string;
  priceCents: number;
  category?: string;
  image?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export type InventoryRecord = {
  productId: string;
  onHand: number;
  reserved: number;
  available: number;
  reorderPoint: number;
  version: number;
  updatedAt: string;
};

export type MovementType = "ADJUSTMENT" | "RESERVATION" | "RELEASE" | "SALE" | "RETURN";

export type InventoryMovementRecord = {
  id: string;
  productId: string;
  type: MovementType;
  quantity: number;
  idempotencyKey: string;
  reference?: string;
  note?: string;
  adminUserId?: string;
  createdAt: string;
};

export type CartItemRecord = { productId: string; quantity: number };
export type CartRecord = { id: string; tokenHash: string; items: CartItemRecord[]; expiresAtEpoch: number; createdAt: string; updatedAt: string };

export type OrderStatus = "PENDING_QUOTE" | "AWAITING_PAYMENT" | "PAID" | "PROCESSING" | "SHIPPED" | "COMPLETED" | "CANCELLED" | "EXPIRED";
export type PaymentStatus = "PENDING" | "SUCCEEDED" | "FAILED" | "CANCELLED" | "REFUNDED";
export type AddressRecord = { province: string; city: string; line1: string; line2?: string; reference?: string };
export type OrderItemRecord = { id: string; productId: string; productName: string; unitPriceCents: number; quantity: number };
export type ShippingQuoteRecord = { amountCents: number; note?: string; expiresAt: string; createdById: string; createdAt: string };

export type OrderRecord = {
  id: string;
  number: string;
  lookupTokenHash: string;
  status: OrderStatus;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  currency: "USD";
  subtotalCents: number;
  shippingCents?: number;
  totalCents?: number;
  inventoryReserved: boolean;
  notes?: string;
  address: AddressRecord;
  items: OrderItemRecord[];
  shippingQuote?: ShippingQuoteRecord;
  createdAt: string;
  updatedAt: string;
};

export type ReceiptMetadata = { id: string; objectKey: string; originalName: string; mimeType: string; size: number; uploadedAt: string; reviewedAt?: string; reviewNote?: string };
export type PaymentRecord = { id: string; orderId: string; method: "BANK_TRANSFER"; status: PaymentStatus; amountCents: number; idempotencyKey: string; receipt?: ReceiptMetadata; createdAt: string; updatedAt: string };

export type AdminUserRecord = { id: string; email: string; passwordHash: string; active: boolean; createdAt: string; updatedAt: string };
export type AdminSessionRecord = { tokenHash: string; userId: string; csrfHash: string; expiresAtEpoch: number; revokedAt?: string; createdAt: string };
export type LoginAttemptRecord = { identifierHash: string; attempts: number; windowStartedAtEpoch: number; blockedUntilEpoch?: number; expiresAtEpoch: number };
export type AuditRecord = { id: string; action: string; entityType: string; entityId?: string; adminUserId?: string; metadata?: Record<string, unknown>; createdAt: string };
