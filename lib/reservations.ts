import { repositories } from "./repositories";

export async function expireReservations() {
  return repositories.orders.expireReservations(new Date().toISOString());
}
