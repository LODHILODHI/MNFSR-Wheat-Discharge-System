import "dotenv/config";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { Prisma, PrismaClient } from "../generated/prisma/client";
import bcrypt from "bcryptjs";

type Tx = Prisma.TransactionClient;

type PasscoZone = {
  sr_no: number;
  zone: string;
  code: string;
  province: string;
  district: string;
  closing: {
    local: string;
    imported: string;
    total: string;
  };
};

type PasscoReport = {
  source: string;
  stock_date: string;
  zones: PasscoZone[];
  grand_total: {
    closing: {
      local: string;
      imported: string;
      total: string;
    };
  };
};

const PASSCO_MARKER_CODE = "HFZ-01";
const BAG_WEIGHT_KG = "1.000";

function required(name: string) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable: ${name}`);
  }
  return value;
}

function mtToKg(mt: string) {
  return new Prisma.Decimal(mt).mul(1000).toDecimalPlaces(3);
}

function loadPasscoReport(): PasscoReport {
  const filePath = path.join(process.cwd(), "prisma", "data", "passco-zone-stock-2026-12-26.json");
  return JSON.parse(readFileSync(filePath, "utf8")) as PasscoReport;
}

async function applyOpeningStock(
  tx: Tx,
  input: {
    warehouseId: string;
    userId: string;
    wheatType: "LOCAL" | "IMPORTED";
    quantityKg: Prisma.Decimal;
  },
) {
  if (input.quantityKg.lte(0)) {
    return;
  }

  const bags = Number(input.quantityKg.toFixed(0));
  if (!input.quantityKg.equals(bags)) {
    throw new Error(`PASSCO quantity is not a whole kilogram value: ${input.quantityKg.toFixed(3)}`);
  }

  const bagWeightKg = new Prisma.Decimal(BAG_WEIGHT_KG);

  await tx.stockBalance.create({
    data: {
      warehouseId: input.warehouseId,
      wheatType: input.wheatType,
      bagWeightKg,
      condition: "GOOD",
      bags,
      quantityKg: input.quantityKg,
    },
  });

  await tx.stockLedger.create({
    data: {
      warehouseId: input.warehouseId,
      wheatType: input.wheatType,
      bagWeightKg,
      condition: "GOOD",
      bagsDelta: bags,
      kgDelta: input.quantityKg,
      sourceType: "OPENING_STOCK",
      sourceId: input.warehouseId,
      userId: input.userId,
    },
  });
}

async function ensureSuperAdmin(prisma: PrismaClient) {
  const email = required("SUPER_ADMIN_EMAIL").trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });

  if (existing) {
    console.log(`Super admin left unchanged: ${email}`);
    return existing;
  }

  const created = await prisma.user.create({
    data: {
      email,
      name: required("SUPER_ADMIN_NAME"),
      passwordHash: await bcrypt.hash(required("SUPER_ADMIN_PASSWORD"), 12),
      role: "SUPER_ADMIN",
      mustChangePassword: true,
      isActive: true,
    },
  });
  console.log(`Created super admin: ${email}`);
  return created;
}

async function clearOperationalData(prisma: PrismaClient) {
  await prisma.complaintMessage.deleteMany();
  await prisma.complaint.deleteMany();
  await prisma.attachment.deleteMany();
  await prisma.recoveryLine.deleteMany();
  await prisma.recovery.deleteMany();
  await prisma.dispatchLine.deleteMany();
  await prisma.dispatch.deleteMany();
  await prisma.stockInLine.deleteMany();
  await prisma.stockIn.deleteMany();
  await prisma.stockLedger.deleteMany();
  await prisma.stockBalance.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.session.deleteMany({ where: { user: { role: "ADMIN" } } });
  await prisma.user.deleteMany({ where: { role: "ADMIN" } });
  await prisma.warehouse.deleteMany();
}

async function seedPasscoStock(prisma: PrismaClient, superAdminId: string) {
  const alreadySeeded = await prisma.warehouse.findUnique({
    where: { code: PASSCO_MARKER_CODE },
  });
  if (alreadySeeded) {
    console.log("PASSCO zone stock already exists. Skipping real-data seed.");
    return;
  }

  const report = loadPasscoReport();
  const closingLocal = report.zones.reduce(
    (total, zone) => total.add(zone.closing.local),
    new Prisma.Decimal(0),
  );
  const closingImported = report.zones.reduce(
    (total, zone) => total.add(zone.closing.imported),
    new Prisma.Decimal(0),
  );
  const closingTotal = closingLocal.add(closingImported);

  if (
    !closingLocal.equals(report.grand_total.closing.local) ||
    !closingImported.equals(report.grand_total.closing.imported) ||
    !closingTotal.equals(report.grand_total.closing.total)
  ) {
    throw new Error("PASSCO zone closing totals do not match the grand total.");
  }

  await clearOperationalData(prisma);

  const stockDate = new Date(`${report.stock_date}T05:00:00.000Z`);

  await prisma.$transaction(
    async (tx) => {
      for (const zone of report.zones) {
        const localKg = mtToKg(zone.closing.local);
        const importedKg = mtToKg(zone.closing.imported);
        const totalMt = new Prisma.Decimal(zone.closing.total);
        const capacityMt = totalMt.add(500).toDecimalPlaces(3);
        const openingLines = [
          localKg.gt(0)
            ? {
                wheatType: "LOCAL",
                bagWeightKg: BAG_WEIGHT_KG,
                numberOfBags: Number(localKg.toFixed(0)),
                condition: "GOOD",
              }
            : null,
          importedKg.gt(0)
            ? {
                wheatType: "IMPORTED",
                bagWeightKg: BAG_WEIGHT_KG,
                numberOfBags: Number(importedKg.toFixed(0)),
                condition: "GOOD",
              }
            : null,
        ].filter((line) => line !== null);

        const warehouse = await tx.warehouse.create({
          data: {
            name: `${zone.zone} PASSCO Zone`,
            code: zone.code,
            province: zone.province,
            district: zone.district,
            address: `${zone.zone} PASSCO wheat stock zone`,
            capacityMt,
            inChargeName: "PASSCO Zone In-charge",
            inChargePhone: "03000000000",
            setupCompletedAt: stockDate,
            setupCompletedById: superAdminId,
            setupSnapshot: {
              source: report.source,
              stockDate: report.stock_date,
              capacityMt: capacityMt.toFixed(3),
              openingLines,
              openingKg: mtToKg(zone.closing.total).toFixed(3),
              closingMt: zone.closing,
            },
            createdById: superAdminId,
          },
        });

        await applyOpeningStock(tx, {
          warehouseId: warehouse.id,
          userId: superAdminId,
          wheatType: "LOCAL",
          quantityKg: localKg,
        });
        await applyOpeningStock(tx, {
          warehouseId: warehouse.id,
          userId: superAdminId,
          wheatType: "IMPORTED",
          quantityKg: importedKg,
        });
      }
    },
    { timeout: 60000 },
  );

  console.log(
    `Seeded ${report.zones.length} PASSCO zones with closing stock dated ${report.stock_date}.`,
  );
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

  const superAdmin = await ensureSuperAdmin(prisma);
  await seedPasscoStock(prisma, superAdmin.id);
  await prisma.$disconnect();
}

main().catch(async (error) => {
  console.error(error);
  process.exit(1);
});
