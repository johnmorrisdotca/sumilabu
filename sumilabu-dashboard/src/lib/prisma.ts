import { PrismaClient } from "@prisma/client";

declare global {
  var sumilabuPrisma: PrismaClient | undefined;
}

export const prisma =
  globalThis.sumilabuPrisma ??
  new PrismaClient({
    log: ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalThis.sumilabuPrisma = prisma;
}
