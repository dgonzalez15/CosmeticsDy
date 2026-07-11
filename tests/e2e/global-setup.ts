import { PrismaClient } from "@prisma/client";

export default async function globalSetup() {
  const prisma = new PrismaClient();
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    throw new Error("PostgreSQL no está disponible. Inícialo con: brew services start postgresql@17");
  } finally {
    await prisma.$disconnect();
  }
}
