import "dotenv/config";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { Prisma, PrismaClient } from "../generated/prisma/client";
import bcrypt from "bcryptjs";

type Tx = Prisma.TransactionClient;

type StockDelta = {
  wheatType: "LOCAL" | "IMPORTED";
  bagWeightKg: string;
  condition: "GOOD" | "DAMAGED";
  bagsDelta: number;
};

function required(name: string) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable: ${name}`);
  }
  return value;
}

function kg(bagWeightKg: string, bags: number) {
  return new Prisma.Decimal(bagWeightKg).mul(bags).toDecimalPlaces(3);
}

async function applyStock(
  tx: Tx,
  input: {
    warehouseId: string;
    userId: string;
    sourceType: "OPENING_STOCK" | "STOCK_IN" | "DISPATCH" | "RECOVERY";
    sourceId: string;
    deltas: StockDelta[];
  },
) {
  for (const delta of input.deltas) {
    const bagWeightKg = new Prisma.Decimal(delta.bagWeightKg).toDecimalPlaces(3);
    const kgDelta = kg(delta.bagWeightKg, delta.bagsDelta);
    const existing = await tx.stockBalance.findUnique({
      where: {
        warehouseId_wheatType_bagWeightKg_condition: {
          warehouseId: input.warehouseId,
          wheatType: delta.wheatType,
          bagWeightKg,
          condition: delta.condition,
        },
      },
    });

    const nextBags = (existing?.bags ?? 0) + delta.bagsDelta;
    const nextKg = new Prisma.Decimal(existing?.quantityKg ?? 0).add(kgDelta).toDecimalPlaces(3);

    if (nextBags < 0 || nextKg.lt(0)) {
      throw new Error("Seed stock cannot go negative.");
    }

    if (existing) {
      await tx.stockBalance.update({
        where: { id: existing.id },
        data: { bags: nextBags, quantityKg: nextKg },
      });
    } else {
      await tx.stockBalance.create({
        data: {
          warehouseId: input.warehouseId,
          wheatType: delta.wheatType,
          bagWeightKg,
          condition: delta.condition,
          bags: nextBags,
          quantityKg: nextKg,
        },
      });
    }

    await tx.stockLedger.create({
      data: {
        warehouseId: input.warehouseId,
        wheatType: delta.wheatType,
        bagWeightKg,
        condition: delta.condition,
        bagsDelta: delta.bagsDelta,
        kgDelta,
        sourceType: input.sourceType,
        sourceId: input.sourceId,
        userId: input.userId,
      },
    });
  }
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

async function seedDemoData(prisma: PrismaClient, superAdminId: string) {
  const alreadySeeded = await prisma.warehouse.findUnique({ where: { code: "ISB-01" } });
  if (alreadySeeded) {
    console.log("Demo warehouses already exist. Skipping demo seed.");
    return;
  }

  const passwordHash = await bcrypt.hash("Warehouse@2026", 12);

  await prisma.$transaction(async (tx) => {
    const islamabad = await tx.warehouse.create({
      data: {
        name: "Islamabad Central Warehouse",
        code: "ISB-01",
        province: "Islamabad Capital Territory",
        district: "Islamabad",
        address: "I-9 Industrial Area, Islamabad",
        createdById: superAdminId,
      },
    });
    const lahore = await tx.warehouse.create({
      data: {
        name: "Lahore Township Warehouse",
        code: "LHR-01",
        province: "Punjab",
        district: "Lahore",
        address: "Township Grain Market, Lahore",
        createdById: superAdminId,
      },
    });
    const karachi = await tx.warehouse.create({
      data: {
        name: "Karachi Keamari Warehouse",
        code: "KHI-01",
        province: "Sindh",
        district: "Karachi",
        address: "Keamari Harbour Road, Karachi",
        createdById: superAdminId,
      },
    });
    const peshawar = await tx.warehouse.create({
      data: {
        name: "Peshawar Ring Road Warehouse",
        code: "PEW-01",
        province: "Khyber Pakhtunkhwa",
        district: "Peshawar",
        address: "Ring Road, Peshawar",
        createdById: superAdminId,
      },
    });
    await tx.warehouse.create({
      data: {
        name: "Quetta Western Bypass Warehouse",
        code: "QTA-01",
        province: "Balochistan",
        district: "Quetta",
        address: "Western Bypass, Quetta",
        createdById: superAdminId,
      },
    });

    const isbAdmin = await tx.user.create({
      data: {
        email: "admin.isb01@mnfsr-wheat.local",
        name: "Ayesha Khan",
        fatherName: "Imran Khan",
        cnic: "61101-1234567-1",
        phone: "03001112233",
        designation: "Warehouse Admin",
        passwordHash,
        role: "ADMIN",
        warehouseId: islamabad.id,
        activeWarehouseId: islamabad.id,
        mustChangePassword: false,
        isActive: true,
      },
    });
    const lhrAdmin = await tx.user.create({
      data: {
        email: "admin.lhr01@mnfsr-wheat.local",
        name: "Bilal Ahmed",
        fatherName: "Tariq Ahmed",
        cnic: "35202-2345678-2",
        phone: "03002223344",
        designation: "Warehouse Admin",
        passwordHash,
        role: "ADMIN",
        warehouseId: lahore.id,
        activeWarehouseId: lahore.id,
        mustChangePassword: false,
        isActive: true,
      },
    });
    const khiAdmin = await tx.user.create({
      data: {
        email: "admin.khi01@mnfsr-wheat.local",
        name: "Sanaullah Memon",
        fatherName: "Abdul Memon",
        cnic: "42101-3456789-3",
        phone: "03003334455",
        designation: "Warehouse Admin",
        passwordHash,
        role: "ADMIN",
        warehouseId: karachi.id,
        activeWarehouseId: karachi.id,
        mustChangePassword: false,
        isActive: true,
      },
    });
    await tx.user.create({
      data: {
        email: "admin.pew01@mnfsr-wheat.local",
        name: "Nadia Afridi",
        fatherName: "Rahim Afridi",
        cnic: "17301-4567890-4",
        phone: "03004445566",
        designation: "Warehouse Admin",
        passwordHash,
        role: "ADMIN",
        warehouseId: peshawar.id,
        activeWarehouseId: peshawar.id,
        mustChangePassword: false,
        isActive: true,
      },
    });

    const isbOpening = [
      { wheatType: "LOCAL" as const, bagWeightKg: "50.000", numberOfBags: 800, condition: "GOOD" as const },
      { wheatType: "IMPORTED" as const, bagWeightKg: "50.000", numberOfBags: 400, condition: "GOOD" as const },
    ];
    await tx.warehouse.update({
      where: { id: islamabad.id },
      data: {
        capacityMt: "2500.000",
        inChargeName: "Ayesha Khan",
        inChargePhone: "03001112233",
        setupCompletedAt: new Date("2026-12-10T05:00:00.000Z"),
        setupCompletedById: isbAdmin.id,
        setupSnapshot: {
          capacityMt: "2500.000",
          inChargeName: "Ayesha Khan",
          inChargePhone: "03001112233",
          openingLines: isbOpening,
          openingKg: "60000.000",
        },
      },
    });
    await applyStock(tx, {
      warehouseId: islamabad.id,
      userId: isbAdmin.id,
      sourceType: "OPENING_STOCK",
      sourceId: islamabad.id,
      deltas: isbOpening.map((line) => ({
        wheatType: line.wheatType,
        bagWeightKg: line.bagWeightKg,
        condition: line.condition,
        bagsDelta: line.numberOfBags,
      })),
    });

    const lhrOpening = [
      { wheatType: "LOCAL" as const, bagWeightKg: "50.000", numberOfBags: 1200, condition: "GOOD" as const },
      { wheatType: "IMPORTED" as const, bagWeightKg: "100.000", numberOfBags: 600, condition: "GOOD" as const },
    ];
    await tx.warehouse.update({
      where: { id: lahore.id },
      data: {
        capacityMt: "4000.000",
        inChargeName: "Bilal Ahmed",
        inChargePhone: "03002223344",
        setupCompletedAt: new Date("2026-12-11T05:00:00.000Z"),
        setupCompletedById: lhrAdmin.id,
        setupSnapshot: {
          capacityMt: "4000.000",
          inChargeName: "Bilal Ahmed",
          inChargePhone: "03002223344",
          openingLines: lhrOpening,
          openingKg: "120000.000",
        },
      },
    });
    await applyStock(tx, {
      warehouseId: lahore.id,
      userId: lhrAdmin.id,
      sourceType: "OPENING_STOCK",
      sourceId: lahore.id,
      deltas: lhrOpening.map((line) => ({
        wheatType: line.wheatType,
        bagWeightKg: line.bagWeightKg,
        condition: line.condition,
        bagsDelta: line.numberOfBags,
      })),
    });

    const khiOpening = [
      { wheatType: "LOCAL" as const, bagWeightKg: "50.000", numberOfBags: 500, condition: "GOOD" as const },
      { wheatType: "IMPORTED" as const, bagWeightKg: "50.000", numberOfBags: 2000, condition: "GOOD" as const },
    ];
    await tx.warehouse.update({
      where: { id: karachi.id },
      data: {
        capacityMt: "5000.000",
        inChargeName: "Sanaullah Memon",
        inChargePhone: "03003334455",
        setupCompletedAt: new Date("2026-12-12T05:00:00.000Z"),
        setupCompletedById: khiAdmin.id,
        setupSnapshot: {
          capacityMt: "5000.000",
          inChargeName: "Sanaullah Memon",
          inChargePhone: "03003334455",
          openingLines: khiOpening,
          openingKg: "125000.000",
        },
      },
    });
    await applyStock(tx, {
      warehouseId: karachi.id,
      userId: khiAdmin.id,
      sourceType: "OPENING_STOCK",
      sourceId: karachi.id,
      deltas: khiOpening.map((line) => ({
        wheatType: line.wheatType,
        bagWeightKg: line.bagWeightKg,
        condition: line.condition,
        bagsDelta: line.numberOfBags,
      })),
    });

    const isbStockIn = await tx.stockIn.create({
      data: {
        warehouseId: islamabad.id,
        wheatType: "LOCAL",
        sourceReference: "PASSCO-ISB-4412",
        stockInDate: new Date("2026-12-18"),
        remarks: "Local wheat received from PASSCO Islamabad.",
        totalBags: 200,
        totalKg: "20000.000",
        createdById: superAdminId,
        lines: { create: [{ bagWeightKg: "100.000", numberOfBags: 200, totalKg: "20000.000" }] },
      },
    });
    await applyStock(tx, {
      warehouseId: islamabad.id,
      userId: superAdminId,
      sourceType: "STOCK_IN",
      sourceId: isbStockIn.id,
      deltas: [{ wheatType: "LOCAL", bagWeightKg: "100.000", condition: "GOOD", bagsDelta: 200 }],
    });

    const lhrStockIn = await tx.stockIn.create({
      data: {
        warehouseId: lahore.id,
        wheatType: "IMPORTED",
        sourceReference: "TCP-LHR-1180",
        stockInDate: new Date("2026-12-19"),
        remarks: "Imported wheat received through TCP Lahore.",
        totalBags: 100,
        totalKg: "10000.000",
        createdById: superAdminId,
        lines: { create: [{ bagWeightKg: "100.000", numberOfBags: 100, totalKg: "10000.000" }] },
      },
    });
    await applyStock(tx, {
      warehouseId: lahore.id,
      userId: superAdminId,
      sourceType: "STOCK_IN",
      sourceId: lhrStockIn.id,
      deltas: [{ wheatType: "IMPORTED", bagWeightKg: "100.000", condition: "GOOD", bagsDelta: 100 }],
    });

    const khiStockIn = await tx.stockIn.create({
      data: {
        warehouseId: karachi.id,
        wheatType: "LOCAL",
        sourceReference: "PASSCO-KHI-2209",
        stockInDate: new Date("2026-12-20"),
        remarks: "Local wheat received for Karachi reserve.",
        totalBags: 300,
        totalKg: "15000.000",
        createdById: superAdminId,
        lines: { create: [{ bagWeightKg: "50.000", numberOfBags: 300, totalKg: "15000.000" }] },
      },
    });
    await applyStock(tx, {
      warehouseId: karachi.id,
      userId: superAdminId,
      sourceType: "STOCK_IN",
      sourceId: khiStockIn.id,
      deltas: [{ wheatType: "LOCAL", bagWeightKg: "50.000", condition: "GOOD", bagsDelta: 300 }],
    });

    const isbDispatch = await tx.dispatch.create({
      data: {
        warehouseId: islamabad.id,
        wheatType: "LOCAL",
        challanNumber: "GP-ISB-01-20261221-0001",
        requestedKg: "5000.000",
        releasedKg: "5000.000",
        differenceKg: "0.000",
        requestReference: "REL-ISB-0901",
        requestDate: new Date("2026-12-21"),
        destinationPlace: "Rawalpindi Flour Mill",
        destinationProvince: "Punjab",
        destinationDistrict: "Rawalpindi",
        destinationAddress: "Pirwadhai, Rawalpindi",
        receiverName: "Kashif Mehmood",
        receiverPhone: "03005556677",
        vehicleRegistration: "ICT-9087",
        vehicleType: "Truck",
        transporter: "National Logistics",
        driverName: "Shahid Iqbal",
        driverCnic: "37405-5678901-5",
        driverPhone: "03006667788",
        licenceNumber: "ICT-LHR-88921",
        licenceExpiry: new Date("2027-11-30"),
        plateVisibleConfirmed: true,
        totalBags: 100,
        createdById: isbAdmin.id,
        lines: { create: [{ bagWeightKg: "50.000", numberOfBags: 100, totalKg: "5000.000" }] },
      },
    });
    await applyStock(tx, {
      warehouseId: islamabad.id,
      userId: isbAdmin.id,
      sourceType: "DISPATCH",
      sourceId: isbDispatch.id,
      deltas: [{ wheatType: "LOCAL", bagWeightKg: "50.000", condition: "GOOD", bagsDelta: -100 }],
    });

    const lhrDispatch = await tx.dispatch.create({
      data: {
        warehouseId: lahore.id,
        wheatType: "IMPORTED",
        challanNumber: "GP-LHR-01-20261222-0001",
        requestedKg: "8000.000",
        releasedKg: "8000.000",
        differenceKg: "0.000",
        requestReference: "REL-LHR-0440",
        requestDate: new Date("2026-12-22"),
        destinationPlace: "Faisalabad Utility Store",
        destinationProvince: "Punjab",
        destinationDistrict: "Faisalabad",
        destinationAddress: "D Ground, Faisalabad",
        receiverName: "Naveed Akhtar",
        receiverPhone: "03007778899",
        vehicleRegistration: "LES-4521",
        vehicleType: "Truck",
        transporter: "Punjab Carriers",
        driverName: "Asif Raza",
        driverCnic: "33100-6789012-6",
        driverPhone: "03008889900",
        licenceNumber: "LHR-FSB-22018",
        licenceExpiry: new Date("2028-03-15"),
        plateVisibleConfirmed: true,
        totalBags: 80,
        createdById: lhrAdmin.id,
        lines: { create: [{ bagWeightKg: "100.000", numberOfBags: 80, totalKg: "8000.000" }] },
      },
    });
    await applyStock(tx, {
      warehouseId: lahore.id,
      userId: lhrAdmin.id,
      sourceType: "DISPATCH",
      sourceId: lhrDispatch.id,
      deltas: [{ wheatType: "IMPORTED", bagWeightKg: "100.000", condition: "GOOD", bagsDelta: -80 }],
    });

    const isbRecovery = await tx.recovery.create({
      data: {
        warehouseId: islamabad.id,
        wheatType: "LOCAL",
        recoveryNumber: "RC-ISB-01-20261223-0001",
        recoveredFromName: "Ali Raza",
        recoveredFromFather: "Muhammad Raza",
        recoveredFromCnic: "61101-7890123-7",
        recoveredFromPhone: "03009990011",
        recoveredFromAddress: "G-9 Markaz, Islamabad",
        recoveryDate: new Date("2026-12-23"),
        place: "Tarnol, Islamabad",
        reason: "Wheat recovered during market inspection.",
        firCaseNumber: "FIR-ISB-118/2026",
        recoveringOfficerName: "Inspector Kamran Shah",
        remarks: "Bags returned to Islamabad Central Warehouse.",
        goodBags: 20,
        goodKg: "1000.000",
        damagedBags: 4,
        damagedKg: "200.000",
        createdById: isbAdmin.id,
        lines: {
          create: [
            { bagWeightKg: "50.000", numberOfBags: 20, totalKg: "1000.000", condition: "GOOD" },
            { bagWeightKg: "50.000", numberOfBags: 4, totalKg: "200.000", condition: "DAMAGED" },
          ],
        },
      },
    });
    await applyStock(tx, {
      warehouseId: islamabad.id,
      userId: isbAdmin.id,
      sourceType: "RECOVERY",
      sourceId: isbRecovery.id,
      deltas: [
        { wheatType: "LOCAL", bagWeightKg: "50.000", condition: "GOOD", bagsDelta: 20 },
        { wheatType: "LOCAL", bagWeightKg: "50.000", condition: "DAMAGED", bagsDelta: 4 },
      ],
    });

    const lhrRecovery = await tx.recovery.create({
      data: {
        warehouseId: lahore.id,
        wheatType: "LOCAL",
        recoveryNumber: "RC-LHR-01-20261224-0001",
        recoveredFromName: "Javed Iqbal",
        recoveredFromFather: "Allah Ditta",
        recoveredFromCnic: "35201-8901234-8",
        recoveredFromPhone: "03001239876",
        recoveredFromAddress: "Shahdara, Lahore",
        recoveryDate: new Date("2026-12-24"),
        place: "Shahdara, Lahore",
        reason: "Recovered from an unlicensed storage point.",
        firCaseNumber: "FIR-LHR-76/2026",
        recoveringOfficerName: "SI Farhan Malik",
        remarks: "Reviewed by Super Admin.",
        goodBags: 10,
        goodKg: "500.000",
        damagedBags: 2,
        damagedKg: "100.000",
        createdById: lhrAdmin.id,
        reviewedAt: new Date("2026-12-25T06:00:00.000Z"),
        reviewedById: superAdminId,
        lines: {
          create: [
            { bagWeightKg: "50.000", numberOfBags: 10, totalKg: "500.000", condition: "GOOD" },
            { bagWeightKg: "50.000", numberOfBags: 2, totalKg: "100.000", condition: "DAMAGED" },
          ],
        },
      },
    });
    await applyStock(tx, {
      warehouseId: lahore.id,
      userId: lhrAdmin.id,
      sourceType: "RECOVERY",
      sourceId: lhrRecovery.id,
      deltas: [
        { wheatType: "LOCAL", bagWeightKg: "50.000", condition: "GOOD", bagsDelta: 10 },
        { wheatType: "LOCAL", bagWeightKg: "50.000", condition: "DAMAGED", bagsDelta: 2 },
      ],
    });

    const complaint = await tx.complaint.create({
      data: {
        warehouseId: islamabad.id,
        raisedById: isbAdmin.id,
        targetType: "DISPATCH",
        targetId: isbDispatch.id,
        description: "Receiver phone number on gate pass GP-ISB-01-20261221-0001 was typed incorrectly.",
        correctValues: { text: "Correct receiver phone is 03005550011." },
        status: "PENDING",
      },
    });
    await tx.complaintMessage.create({
      data: {
        complaintId: complaint.id,
        userId: isbAdmin.id,
        message: "Please correct the receiver phone before the next audit.",
      },
    });

    await tx.auditLog.createMany({
      data: [
        {
          userId: superAdminId,
          action: "CREATE",
          entityType: "warehouse",
          entityId: islamabad.id,
          newValues: { code: "ISB-01", name: islamabad.name },
        },
        {
          userId: isbAdmin.id,
          action: "SETUP",
          entityType: "warehouse",
          entityId: islamabad.id,
          newValues: { capacityMt: "2500.000" },
        },
        {
          userId: isbAdmin.id,
          action: "CREATE",
          entityType: "dispatch",
          entityId: isbDispatch.id,
          newValues: { challanNumber: isbDispatch.challanNumber },
        },
        {
          userId: isbAdmin.id,
          action: "COMPLAINT_CREATE",
          entityType: "complaint",
          entityId: complaint.id,
        },
      ],
    });
  }, { timeout: 30000 });

  console.log("Demo warehouses, admins, stock, dispatches, recoveries, and complaints seeded.");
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
  await seedDemoData(prisma, superAdmin.id);
  await prisma.$disconnect();
}

main().catch(async (error) => {
  console.error(error);
  process.exit(1);
});
