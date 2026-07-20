import { TransactionCanceledException } from "@aws-sdk/client-dynamodb";
import { type DynamoDBDocumentClient, TransactWriteCommand } from "@aws-sdk/lib-dynamodb";
import { z } from "zod";
import { hashPassword } from "./password";

const SINGLE_ADMIN_LOCK = "__dycosmetic_single_admin__";

const inputSchema = z.object({
  tableName: z.string().trim().min(3).max(255),
  email: z.email().max(254).transform((value) => value.trim().toLowerCase()),
  password: z.string()
    .min(14, "La contraseña debe tener al menos 14 caracteres")
    .max(200, "La contraseña no puede superar 200 caracteres")
    .regex(/[a-z]/, "La contraseña debe incluir una letra minúscula")
    .regex(/[A-Z]/, "La contraseña debe incluir una letra mayúscula")
    .regex(/[0-9]/, "La contraseña debe incluir un número")
    .regex(/[^A-Za-z0-9]/, "La contraseña debe incluir un símbolo"),
});

export type AdminBootstrapInput = z.input<typeof inputSchema>;

export class AdminBootstrapError extends Error {
  constructor(
    public readonly code: "INVALID_INPUT" | "ADMIN_ALREADY_EXISTS",
    message: string,
  ) {
    super(message);
    this.name = "AdminBootstrapError";
  }
}

export async function bootstrapAdmin(
  client: DynamoDBDocumentClient,
  input: AdminBootstrapInput,
  now: () => Date = () => new Date(),
) {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) {
    throw new AdminBootstrapError(
      "INVALID_INPUT",
      parsed.error.issues[0]?.message || "Datos de administrador inválidos",
    );
  }

  const timestamp = now().toISOString();
  const user = {
    id: parsed.data.email,
    email: parsed.data.email,
    passwordHash: hashPassword(parsed.data.password),
    active: true,
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  try {
    await client.send(new TransactWriteCommand({
      TransactItems: [
        {
          Put: {
            TableName: parsed.data.tableName,
            Item: user,
            ConditionExpression: "attribute_not_exists(email)",
          },
        },
        {
          Put: {
            TableName: parsed.data.tableName,
            Item: {
              email: SINGLE_ADMIN_LOCK,
              entityType: "ADMIN_LOCK",
              adminEmail: parsed.data.email,
              createdAt: timestamp,
            },
            ConditionExpression: "attribute_not_exists(email)",
          },
        },
      ],
    }));
  } catch (error) {
    if (error instanceof TransactionCanceledException || (error as { name?: string })?.name === "TransactionCanceledException") {
      throw new AdminBootstrapError(
        "ADMIN_ALREADY_EXISTS",
        "El administrador inicial ya existe. No se creó otro usuario.",
      );
    }
    throw error;
  }

  return { email: user.email, createdAt: user.createdAt };
}
