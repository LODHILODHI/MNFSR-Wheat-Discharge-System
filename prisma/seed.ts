import "dotenv/config";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { Prisma, PrismaClient } from "../generated/prisma/client";
import bcrypt from "bcryptjs";

type Tx = Prisma.TransactionClient;

type Qty = {
  local: string;
  imported: string;
  total: string;
};

type PasscoZone = {
  sr_no: number;
  zone: string;
  code: string;
  province: string;
  district: string;
  opening: Qty;
  shortage_theft: Qty;
  damaged_pcsir_unfit: Qty;
  damaged_flood: Qty;
  deteriorated: Qty;
  total_losses: Qty;
  dispatch: Qty;
  closing: Qty;
};

type PasscoReport = {
  source: string;
  stock_date: string;
  opening_carried_from: string;
  unit: string;
  formulas: {
    total_losses: string;
    closing: string;
  };
  zones: PasscoZone[];
  grand_total: {
    opening: Qty;
    shortage_theft: Qty;
    damaged_pcsir_unfit: Qty;
    damaged_flood: Qty;
    deteriorated: Qty;
    total_losses: Qty;
    dispatch: Qty;
    closing: Qty;
  };
};

const PASSCO_MARKER_CODE = "HFZ-01";
const BAG_WEIGHT_KG = "1.000";
const METRICS = [
  "opening",
  "shortage_theft",
  "damaged_pcsir_unfit",
  "damaged_flood",
  "deteriorated",
  "total_losses",
  "dispatch",
  "closing",
] as const;

function required(name: string) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable: ${name}`);
  }
  return value;
}

function dec(value: string) {
  return new Prisma.Decimal(value);
}

function mtToKg(mt: string) {
  return dec(mt).mul(1000).toDecimalPlaces(3);
}

function dateOnly(value: string) {
  return new Date(`${value}T00:00:00.000Z`);
}

function loadPasscoReport(): PasscoReport {
  const filePath = path.join(process.cwd(), "prisma", "data", "passco-zone-stock-2026-12-26.json");
  return JSON.parse(readFileSync(filePath, "utf8")) as PasscoReport;
}

function assertQty(label: string, qty: Qty) {
  if (!dec(qty.local).add(qty.imported).equals(qty.total)) {
    throw new Error(`${label} local + imported does not equal total.`);
  }
}

function assertPosition(label: string, row: PasscoReport["grand_total"] | PasscoZone) {
  for (const metric of METRICS) {
    assertQty(`${label} ${metric}`, row[metric]);
  }

  for (const side of ["local", "imported", "total"] as const) {
    const losses = dec(row.shortage_theft[side])
      .add(row.damaged_pcsir_unfit[side])
      .add(row.damaged_flood[side])
      .add(row.deteriorated[side]);
    if (!losses.equals(row.total_losses[side])) {
      throw new Error(`${label} ${side} total_losses does not match the formula.`);
    }

    const closing = dec(row.opening[side]).sub(row.total_losses[side]).sub(row.dispatch[side]);
    if (!closing.equals(row.closing[side])) {
      throw new Error(`${label} ${side} closing does not match the formula.`);
    }
  }
}

function assertReport(report: PasscoReport) {
  if (report.zones.length !== 15) {
    throw new Error("PASSCO report must contain 15 zones.");
  }

  for (const zone of report.zones) {
    assertPosition(zone.zone, zone);
  }
  assertPosition("grand_total", report.grand_total);

  for (const metric of METRICS) {
    for (const side of ["local", "imported", "total"] as const) {
      const sum = report.zones.reduce((total, zone) => total.add(zone[metric][side]), dec("0"));
      if (!sum.equals(report.grand_total[metric][side])) {
        throw new Error(`Grand total ${metric}.${side} does not match the zone sum.`);
      }
    }
  }
}

function positionData(row: PasscoReport["grand_total"] | PasscoZone) {
  return {
    openingLocal: dec(row.opening.local),
    openingImported: dec(row.opening.imported),
    openingTotal: dec(row.opening.total),
    shortageTheftLocal: dec(row.shortage_theft.local),
    shortageTheftImported: dec(row.shortage_theft.imported),
    shortageTheftTotal: dec(row.shortage_theft.total),
    damagedPcsirUnfitLocal: dec(row.damaged_pcsir_unfit.local),
    damagedPcsirUnfitImported: dec(row.damaged_pcsir_unfit.imported),
    damagedPcsirUnfitTotal: dec(row.damaged_pcsir_unfit.total),
    damagedFloodLocal: dec(row.damaged_flood.local),
    damagedFloodImported: dec(row.damaged_flood.imported),
    damagedFloodTotal: dec(row.damaged_flood.total),
    deterioratedLocal: dec(row.deteriorated.local),
    deterioratedImported: dec(row.deteriorated.imported),
    deterioratedTotal: dec(row.deteriorated.total),
    totalLossesLocal: dec(row.total_losses.local),
    totalLossesImported: dec(row.total_losses.imported),
    totalLossesTotal: dec(row.total_losses.total),
    dispatchLocal: dec(row.dispatch.local),
    dispatchImported: dec(row.dispatch.imported),
    dispatchTotal: dec(row.dispatch.total),
    closingLocal: dec(row.closing.local),
    closingImported: dec(row.closing.imported),
    closingTotal: dec(row.closing.total),
  };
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
  await prisma.passcoZonePosition.deleteMany();
  await prisma.passcoStockReport.deleteMany();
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

async function createPasscoWarehouses(
  prisma: PrismaClient,
  report: PasscoReport,
  superAdminId: string,
) {
  const stockDate = new Date(`${report.stock_date}T05:00:00.000Z`);

  await prisma.$transaction(
    async (tx) => {
      for (const zone of report.zones) {
        const localKg = mtToKg(zone.closing.local);
        const importedKg = mtToKg(zone.closing.imported);
        const totalMt = dec(zone.closing.total);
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
}

async function storePasscoReport(prisma: PrismaClient, report: PasscoReport) {
  const warehouses = await prisma.warehouse.findMany({
    where: { code: { in: report.zones.map((zone) => zone.code) } },
    select: { id: true, code: true },
  });
  const warehouseByCode = new Map(warehouses.map((warehouse) => [warehouse.code, warehouse.id]));

  await prisma.passcoStockReport.create({
    data: {
      source: report.source,
      stockDate: dateOnly(report.stock_date),
      openingCarriedFrom: dateOnly(report.opening_carried_from),
      unit: report.unit,
      totalLossesFormula: report.formulas.total_losses,
      closingFormula: report.formulas.closing,
      ...positionData(report.grand_total),
      zones: {
        create: report.zones.map((zone) => ({
          srNo: zone.sr_no,
          zone: zone.zone,
          warehouseId: warehouseByCode.get(zone.code) ?? null,
          ...positionData(zone),
        })),
      },
    },
  });
}

async function seedPasscoStock(prisma: PrismaClient, superAdminId: string) {
  const report = loadPasscoReport();
  assertReport(report);

  const stockDate = dateOnly(report.stock_date);
  const existingReport = await prisma.passcoStockReport.findUnique({
    where: { stockDate },
    include: { zones: true },
  });

  if (existingReport?.zones.length === report.zones.length) {
    console.log("PASSCO zone-wise stock report already exists. Skipping real-data seed.");
    return;
  }

  const marker = await prisma.warehouse.findUnique({
    where: { code: PASSCO_MARKER_CODE },
  });

  if (!marker) {
    await clearOperationalData(prisma);
    await createPasscoWarehouses(prisma, report, superAdminId);
    console.log(
      `Seeded ${report.zones.length} PASSCO zones with closing stock dated ${report.stock_date}.`,
    );
  }

  if (existingReport) {
    await prisma.passcoStockReport.delete({ where: { id: existingReport.id } });
  }

  await storePasscoReport(prisma, report);
  console.log(
    `Stored the full PASSCO zone-wise wheat stock report dated ${report.stock_date}.`,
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
