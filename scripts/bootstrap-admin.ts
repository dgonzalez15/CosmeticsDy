#!/usr/bin/env node
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { AdminBootstrapError, bootstrapAdmin } from "../lib/adminBootstrap";

type Arguments = { email?: string; table?: string; region?: string; help?: boolean };
const usage = "npm run admin:bootstrap -- --email admin@ejemplo.com --table NOMBRE_TABLA [--region us-east-1]";

function parseArguments(values: string[]) {
  const result: Arguments = {};
  if (values.length === 1 && values[0] === "--help") return { help: true };
  for (let index = 0; index < values.length; index += 1) {
    const flag = values[index];
    const value = values[index + 1];
    if (!["--email", "--table", "--region"].includes(flag) || !value || value.startsWith("--")) {
      throw new Error(`Argumento inválido: ${flag || "vacío"}`);
    }
    if (flag === "--email") result.email = value;
    if (flag === "--table") result.table = value;
    if (flag === "--region") result.region = value;
    index += 1;
  }
  return result;
}

async function readHidden(label: string) {
  if (!stdin.isTTY || !stdout.isTTY || typeof stdin.setRawMode !== "function") {
    throw new Error("Este comando debe ejecutarse en una terminal interactiva.");
  }

  stdout.write(label);
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding("utf8");

  return new Promise<string>((resolve, reject) => {
    let value = "";
    const finish = () => {
      stdin.off("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write("\n");
    };
    const onData = (chunk: string) => {
      for (const character of chunk) {
        if (character === "\u0003") {
          finish();
          reject(new Error("Operación cancelada."));
          return;
        }
        if (character === "\r" || character === "\n") {
          finish();
          resolve(value);
          return;
        }
        if (character === "\u007f" || character === "\b") {
          if (value.length) {
            value = value.slice(0, -1);
            stdout.write("\b \b");
          }
          continue;
        }
        if (character >= " ") {
          value += character;
          stdout.write("•");
        }
      }
    };
    stdin.on("data", onData);
  });
}

async function main() {
  const args = parseArguments(process.argv.slice(2));
  if (args.help) {
    stdout.write(`${usage}\n\nLa contraseña se solicita de forma interactiva y nunca se acepta como argumento.\n`);
    return;
  }
  const email = args.email || process.env.ADMIN_EMAIL?.trim();
  const tableName = args.table || process.env.DYNAMODB_ADMIN_USERS_TABLE?.trim();
  const region = args.region || process.env.AWS_REGION || "us-east-1";

  if (!email || !tableName) {
    throw new Error(`Uso: ${usage}`);
  }

  stdout.write(`\nDestino del bootstrap\n  Región: ${region}\n  Tabla: ${tableName}\n  Administrador: ${email.toLowerCase()}\n\n`);
  const confirmationReader = createInterface({ input: stdin, output: stdout });
  const confirmation = await confirmationReader.question("Escribe CREAR para confirmar el destino: ");
  confirmationReader.close();
  if (confirmation !== "CREAR") throw new Error("Operación cancelada; no se modificó ningún dato.");

  const password = await readHidden("Contraseña nueva: ");
  const repeatedPassword = await readHidden("Repite la contraseña: ");
  if (password !== repeatedPassword) throw new Error("Las contraseñas no coinciden.");

  const client = DynamoDBDocumentClient.from(new DynamoDBClient({ region }), {
    marshallOptions: { removeUndefinedValues: true },
  });
  const result = await bootstrapAdmin(client, { tableName, email, password });
  stdout.write(`Administrador ${result.email} creado correctamente.\n`);
}

main().catch((error: unknown) => {
  const message = error instanceof AdminBootstrapError || error instanceof Error
    ? error.message
    : "No fue posible crear el administrador.";
  console.error(`Error: ${message}`);
  process.exitCode = 1;
});
