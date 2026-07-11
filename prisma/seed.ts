import { PrismaClient } from "@prisma/client";
import { randomBytes, scryptSync } from "node:crypto";

const prisma = new PrismaClient();

function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${hash}`;
}

async function main() {
  const email = (process.env.ADMIN_EMAIL || "admin@example.com").trim().toLowerCase();
  const password = process.env.ADMIN_BOOTSTRAP_PASSWORD;
  if (!password || password.length < 14) throw new Error("ADMIN_BOOTSTRAP_PASSWORD debe tener 14 caracteres o más");

  await prisma.adminUser.upsert({
    where: { email },
    update: {},
    create: { email, passwordHash: hashPassword(password) },
  });
  console.log(`Administrador preparado: ${email}`);
}

main().finally(() => prisma.$disconnect());
