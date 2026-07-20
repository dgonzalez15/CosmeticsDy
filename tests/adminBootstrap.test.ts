import { TransactionCanceledException } from "@aws-sdk/client-dynamodb";
import { type DynamoDBDocumentClient, TransactWriteCommand } from "@aws-sdk/lib-dynamodb";
import { describe, expect, it, vi } from "vitest";
import { AdminBootstrapError, bootstrapAdmin } from "../lib/adminBootstrap";
import { verifyPassword } from "../lib/password";

const validInput = {
  tableName: "dycosmetic-staging-admin-users",
  email: "Admin@Example.COM",
  password: "DyCosmetic-Segura-2026!",
};

function clientWith(send: (command: TransactWriteCommand) => Promise<unknown>) {
  return { send } as unknown as DynamoDBDocumentClient;
}

describe("bootstrap administrativo", () => {
  it("normaliza el correo, hashea la clave y crea el bloqueo de administrador único", async () => {
    const send = vi.fn(async (command: TransactWriteCommand) => {
      void command;
      return {};
    });
    const result = await bootstrapAdmin(
      clientWith(send),
      validInput,
      () => new Date("2026-07-19T22:00:00.000Z"),
    );

    expect(result).toEqual({ email: "admin@example.com", createdAt: "2026-07-19T22:00:00.000Z" });
    const command = send.mock.calls[0]?.[0] as TransactWriteCommand;
    const writes = command.input.TransactItems || [];
    expect(writes).toHaveLength(2);
    const user = writes[0]?.Put?.Item as Record<string, unknown>;
    expect(user.email).toBe("admin@example.com");
    expect(user.passwordHash).not.toBe(validInput.password);
    expect(verifyPassword(validInput.password, String(user.passwordHash))).toBe(true);
    expect(writes[1]?.Put?.Item).toMatchObject({
      email: "__dycosmetic_single_admin__",
      entityType: "ADMIN_LOCK",
      adminEmail: "admin@example.com",
    });
  });

  it.each([
    "demasiado-corta",
    "SOLO-MAYUSCULAS-2026!",
    "solo-minusculas-2026!",
    "SinNumeros-Segura!",
    "SinSimbolosSegura2026",
  ])("rechaza una contraseña débil: %s", async (password) => {
    await expect(bootstrapAdmin(clientWith(async () => ({})), { ...validInput, password }))
      .rejects.toMatchObject({ code: "INVALID_INPUT" });
  });

  it("impide crear un segundo administrador", async () => {
    const duplicate = new TransactionCanceledException({
      $metadata: {},
      message: "Conditional check failed",
    });
    await expect(bootstrapAdmin(clientWith(async () => { throw duplicate; }), validInput))
      .rejects.toEqual(expect.objectContaining<Partial<AdminBootstrapError>>({
        code: "ADMIN_ALREADY_EXISTS",
      }));
  });
});
