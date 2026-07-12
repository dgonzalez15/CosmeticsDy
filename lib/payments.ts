import { repositories } from "./repositories";

export async function markPaymentSucceeded(paymentId: string, eventId: string, _eventType: string, payload: Record<string, unknown>) {
  const approvedBy = typeof payload.approvedBy === "string" ? payload.approvedBy : "admin";
  return repositories.payments.approveTransfer(paymentId, approvedBy, eventId);
}
