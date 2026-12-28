import "dotenv/config";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../generated/prisma/client";
import bcrypt from "bcryptjs";

function required(name: string) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable: ${name}`);
  }
  return value;
}

async function main() {
  const adapter = new PrismaMariaDb({
    host: required("DATABASE_HOST"),
    user: required("DATABASE_USER"),
    password: required("DATABASE_PASSWORD"),
    database: required("DATABASE_NAME"),
    port: Number(process.env.DATABASE_PORT ?? 3306),
    connectionLimit: 5,
  });
  const prisma = new PrismaClient({ adapter });

  const email = required("SUPER_ADMIN_EMAIL").trim().toLowerCase();
  const password = required("SUPER_ADMIN_PASSWORD");
  const name = required("SUPER_ADMIN_NAME");
  const passwordHash = await bcrypt.hash(password, 12);

  const existing = await prisma.user.findUnique({ where: { email } });

  if (existing) {
    await prisma.user.update({
      where: { email },
      data: {
        name,
        role: "SUPER_ADMIN",
        isActive: true,
        warehouseId: null,
        activeWarehouseId: null,
      },
    });
    console.log(`Super admin already exists: ${email}`);
  } else {
    await prisma.user.create({
      data: {
        email,
        name,
        passwordHash,
        role: "SUPER_ADMIN",
        mustChangePassword: true,
        isActive: true,
      },
    });
    console.log(`Created super admin: ${email}`);
  }

  await prisma.$disconnect();
}

main().catch(async (error) => {
  console.error(error);
  process.exit(1);
});
