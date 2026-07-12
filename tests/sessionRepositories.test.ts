import { describe, expect, it } from "vitest";
import type { AdminUserRecord } from "../lib/domain/types";
import { MemoryLoginAttemptRepository, MemorySessionRepository } from "../lib/repositories/memory/sessionRepository";

const user: AdminUserRecord = { id: "admin@example.com", email: "admin@example.com", passwordHash: "hash", active: true, createdAt: "2026-07-11T20:00:00.000Z", updatedAt: "2026-07-11T20:00:00.000Z" };

describe("sesiones administrativas en memoria", () => {
  it("normaliza el correo y encuentra al usuario por id", async () => {
    const repository = new MemorySessionRepository([user]);
    expect(await repository.getUserByEmail("ADMIN@EXAMPLE.COM")).toMatchObject({ id: user.id });
    expect(await repository.getUserById(user.id)).toMatchObject({ email: user.email });
  });

  it("crea y revoca una sesión sin eliminar su auditoría", async () => {
    const repository = new MemorySessionRepository([user]);
    await repository.putSession({ tokenHash: "token-hash", userId: user.id, csrfHash: "csrf-hash", expiresAtEpoch: 9999999999, createdAt: user.createdAt });
    const active = await repository.getSession("token-hash");
    expect(active).toMatchObject({ userId: user.id });
    expect(active).not.toHaveProperty("revokedAt");
    await repository.revokeSession("token-hash", "2026-07-11T21:00:00.000Z");
    expect(await repository.getSession("token-hash")).toMatchObject({ revokedAt: "2026-07-11T21:00:00.000Z" });
  });

  it("guarda y limpia intentos de acceso", async () => {
    const repository = new MemoryLoginAttemptRepository();
    await repository.put({ identifierHash: "client", attempts: 3, windowStartedAtEpoch: 100, blockedUntilEpoch: 200, expiresAtEpoch: 300 });
    expect(await repository.get("client")).toMatchObject({ attempts: 3, blockedUntilEpoch: 200 });
    await repository.delete("client");
    expect(await repository.get("client")).toBeNull();
  });
});
