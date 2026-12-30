import "server-only";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { Prisma, PrismaClient } from "../generated/prisma/client";

function createPrismaClient() {
  const adapter = new PrismaMariaDb({
    host: process.env.DATABASE_HOST,
    user: process.env.DATABASE_USER,
    password: process.env.DATABASE_PASSWORD,
    database: process.env.DATABASE_NAME,
    port: Number(process.env.DATABASE_PORT ?? 3306),
    connectionLimit: 10,
  });

  return new PrismaClient({ adapter });
}

const prismaSchemaKey = [
  ...Object.values(Prisma.DispatchScalarFieldEnum),
  ...Object.values(Prisma.RecoveryScalarFieldEnum),
].join(",");

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  prismaSchemaKey?: string;
};

function getPrismaClient() {
  if (
    globalForPrisma.prisma &&
    globalForPrisma.prismaSchemaKey === prismaSchemaKey
  ) {
    return globalForPrisma.prisma;
  }

  if (globalForPrisma.prisma) {
    void globalForPrisma.prisma.$disconnect();
  }

  const client = createPrismaClient();

  if (process.env.NODE_ENV !== "production") {
    globalForPrisma.prisma = client;
    globalForPrisma.prismaSchemaKey = prismaSchemaKey;
  }

  return client;
}

export const prisma = getPrismaClient();
