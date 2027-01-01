import "server-only";
import { prisma } from "@/lib/prisma";
import type { SessionUser } from "@/lib/dal";
import { assertWarehouseAccess, scopedWarehouseId } from "@/lib/dal";
import { Prisma } from "../generated/prisma/client";
import { kgToMt, toDecimal } from "@/lib/decimal";
import {
  LATEST_STOCK_SOURCE_TYPES,
  applyLatestStockMovements,
  ledgerAfterBaseline,
} from "@/lib/latest-stock";

const passcoZoneInclude = {
  orderBy: { srNo: "asc" as const },
  include: {
    warehouse: {
      select: {
        id: true,
        code: true,
        name: true,
        district: true,
        province: true,
        users: {
          where: { role: "ADMIN" as const, activeWarehouseId: { not: null }, isActive: true },
          select: { name: true },
          take: 1,
        },
      },
    },
  },
};

export async function listPasscoReports() {
  return prisma.passcoStockReport.findMany({
    orderBy: { stockDate: "desc" },
    select: {
      id: true,
      source: true,
      stockDate: true,
      openingCarriedFrom: true,
      closingLocal: true,
      closingImported: true,
      closingTotal: true,
      _count: { select: { zones: true } },
    },
  });
}

export async function getCanonicalPasscoReport() {
  return prisma.passcoStockReport.findFirst({
    orderBy: { stockDate: "asc" },
    select: {
      id: true,
      stockDate: true,
      source: true,
    },
  });
}

export async function getPasscoStockReport(reportId?: string | null) {
  const canonical = await prisma.passcoStockReport.findFirst({
    orderBy: { stockDate: "asc" },
    include: { zones: passcoZoneInclude },
  });

  if (!canonical) {
    return null;
  }

  if (reportId && reportId !== canonical.id) {
    return null;
  }

  return canonical;
}

export async function getPasscoStockReportForUser(
  user: SessionUser,
  reportId?: string | null,
) {
  const report = await getPasscoStockReport(reportId);
  if (!report) {
    return null;
  }

  if (user.role !== "ADMIN") {
    return report;
  }

  if (!user.warehouseId) {
    return { ...report, zones: [] };
  }

  return {
    ...report,
    zones: report.zones.filter((zone) => zone.warehouseId === user.warehouseId),
  };
}

export async function getPasscoZoneForWarehouse(warehouseId: string, reportId?: string | null) {
  const canonicalId = (await getCanonicalPasscoReport())?.id;
  if (!canonicalId) {
    return null;
  }
  if (reportId && reportId !== canonicalId) {
    return null;
  }

  return prisma.passcoZonePosition.findFirst({
    where: {
      warehouseId,
      reportId: canonicalId,
    },
    include: {
      report: true,
    },
  });
}

export async function getPasscoZoneForUser(
  user: SessionUser,
  warehouseId: string,
  reportId?: string | null,
) {
  assertWarehouseAccess(user, warehouseId);
  return getPasscoZoneForWarehouse(warehouseId, reportId);
}

async function latestStockLedgerRows(warehouseIds: string[], after?: Date) {
  if (warehouseIds.length === 0) {
    return [];
  }

  return prisma.stockLedger.findMany({
    where: {
      warehouseId: { in: warehouseIds },
      sourceType: { in: [...LATEST_STOCK_SOURCE_TYPES] },
      ...(after ? { createdAt: { gt: after } } : {}),
    },
    select: {
      warehouseId: true,
      createdAt: true,
      sourceType: true,
      wheatType: true,
      condition: true,
      kgDelta: true,
    },
    orderBy: { createdAt: "asc" },
  });
}

export async function getLatestPasscoZoneForWarehouse(
  warehouseId: string,
  reportId?: string | null,
) {
  const zone = await getPasscoZoneForWarehouse(warehouseId, reportId);
  if (!zone) {
    return null;
  }

  const ledger = await latestStockLedgerRows([warehouseId], zone.updatedAt);
  return applyLatestStockMovements(zone, ledgerAfterBaseline(ledger, warehouseId, zone.updatedAt));
}

export async function getLatestPasscoZoneForUser(
  user: SessionUser,
  warehouseId: string,
  reportId?: string | null,
) {
  assertWarehouseAccess(user, warehouseId);
  return getLatestPasscoZoneForWarehouse(warehouseId, reportId);
}

export async function listPasscoReportsForWarehouse(warehouseId: string) {
  return prisma.passcoStockReport.findMany({
    orderBy: { stockDate: "desc" },
    select: {
      id: true,
      stockDate: true,
      source: true,
      zones: {
        where: { warehouseId },
        select: { id: true, closingTotal: true },
        take: 1,
      },
    },
  });
}

export async function listWarehousesForUser(user: SessionUser) {
  const warehouseId = scopedWarehouseId(user);

  return prisma.warehouse.findMany({
    where: warehouseId ? { id: warehouseId } : undefined,
    orderBy: { name: "asc" },
    include: {
      users: {
        where: { role: "ADMIN", activeWarehouseId: { not: null } },
        select: { id: true, name: true, email: true, isActive: true },
      },
      stockBalances: {
        select: {
          wheatType: true,
          condition: true,
          quantityKg: true,
        },
      },
    },
  });
}

export async function getWarehouseForUser(user: SessionUser, warehouseId: string) {
  assertWarehouseAccess(user, warehouseId);

  return prisma.warehouse.findUnique({
    where: { id: warehouseId },
    include: {
      users: {
        where: { role: "ADMIN" },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          name: true,
          email: true,
          isActive: true,
          activeWarehouseId: true,
          deactivatedAt: true,
          lastLoginAt: true,
          createdAt: true,
        },
      },
      stockBalances: {
        orderBy: [
          { wheatType: "asc" },
          { condition: "asc" },
          { bagWeightKg: "asc" },
        ],
      },
    },
  });
}

export async function listProvinceAccounts() {
  return prisma.user.findMany({
    where: { role: "PROVINCE" },
    orderBy: [{ isActive: "desc" }, { province: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      province: true,
      activeProvince: true,
      isActive: true,
      lastLoginAt: true,
    },
  });
}

export async function listAdminAccounts() {
  return prisma.user.findMany({
    where: { role: "ADMIN" },
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    include: {
      warehouse: { select: { id: true, name: true, code: true } },
    },
  });
}

export async function getWarehouseStockOverview(warehouseId: string) {
  const [warehouse, balances, ledger] = await Promise.all([
    prisma.warehouse.findUnique({ where: { id: warehouseId } }),
    prisma.stockBalance.findMany({
      where: { warehouseId },
      orderBy: [
        { wheatType: "asc" },
        { condition: "asc" },
        { bagWeightKg: "asc" },
      ],
    }),
    prisma.stockLedger.findMany({
      where: { warehouseId },
      orderBy: { createdAt: "desc" },
      take: 20,
      include: { user: { select: { name: true } } },
    }),
  ]);

  const totals = balances.reduce(
    (acc, balance) => {
      const kg = toDecimal(balance.quantityKg);
      acc.totalKg = acc.totalKg.add(kg);
      if (balance.condition === "DAMAGED") {
        acc.damagedKg = acc.damagedKg.add(kg);
      } else if (balance.wheatType === "LOCAL") {
        acc.localKg = acc.localKg.add(kg);
      } else {
        acc.importedKg = acc.importedKg.add(kg);
      }
      return acc;
    },
    {
      localKg: new Prisma.Decimal(0),
      importedKg: new Prisma.Decimal(0),
      damagedKg: new Prisma.Decimal(0),
      totalKg: new Prisma.Decimal(0),
    },
  );

  const capacityKg = warehouse?.capacityMt
    ? toDecimal(warehouse.capacityMt).mul(1000)
    : null;

  return {
    warehouse,
    balances,
    ledger,
    totals,
    remainingKg: capacityKg ? capacityKg.sub(totals.totalKg) : null,
    remainingMt: capacityKg ? kgToMt(capacityKg.sub(totals.totalKg)) : null,
  };
}

export async function listStockInsForUser(user: SessionUser) {
  const warehouseId = scopedWarehouseId(user);

  return prisma.stockIn.findMany({
    where: warehouseId ? { warehouseId } : undefined,
    orderBy: [{ stockInDate: "desc" }, { createdAt: "desc" }],
    include: {
      warehouse: { select: { id: true, name: true, code: true } },
      createdBy: { select: { name: true } },
    },
  });
}

export async function getStockInForUser(user: SessionUser, stockInId: string) {
  const stockIn = await prisma.stockIn.findUnique({
    where: { id: stockInId },
    include: {
      warehouse: { select: { id: true, name: true, code: true } },
      createdBy: { select: { name: true, email: true } },
      lines: { orderBy: { bagWeightKg: "asc" } },
    },
  });

  if (!stockIn) {
    return null;
  }

  assertWarehouseAccess(user, stockIn.warehouseId);

  const attachments = await prisma.attachment.findMany({
    where: { entityType: "STOCK_IN", entityId: stockIn.id },
    orderBy: { createdAt: "asc" },
  });

  return { ...stockIn, attachments };
}

function resolveListWarehouseId(user: SessionUser, warehouseId?: string) {
  if (warehouseId) {
    assertWarehouseAccess(user, warehouseId);
    return warehouseId;
  }

  return scopedWarehouseId(user);
}

export async function listDispatchesForUser(user: SessionUser, warehouseId?: string) {
  const scopedId = resolveListWarehouseId(user, warehouseId);

  return prisma.dispatch.findMany({
    where: {
      status: "ACTIVE",
      ...(scopedId ? { warehouseId: scopedId } : {}),
    },
    orderBy: [{ dispatchDate: "desc" }, { createdAt: "desc" }],
    include: {
      warehouse: { select: { id: true, name: true, code: true } },
      createdBy: { select: { name: true } },
      _count: { select: { vehicles: true } },
      receipt: {
        select: {
          receivedKg: true,
          damagedKg: true,
          receivedAt: true,
        },
      },
    },
  });
}

export async function getDispatchForUser(user: SessionUser, dispatchId: string) {
  const dispatch = await prisma.dispatch.findUnique({
    where: { id: dispatchId },
    include: {
      warehouse: {
        select: { id: true, name: true, code: true, district: true, province: true },
      },
      createdBy: { select: { name: true, email: true } },
      lines: { orderBy: { bagWeightKg: "asc" } },
      vehicles: { orderBy: { sortOrder: "asc" } },
      receipt: {
        include: {
          receivedBy: { select: { name: true } },
          vehicles: true,
        },
      },
    },
  });

  if (!dispatch || dispatch.status !== "ACTIVE") {
    return null;
  }

  assertWarehouseAccess(user, dispatch.warehouseId);

  const vehicleIds = dispatch.vehicles.map((vehicle) => vehicle.id);
  const attachments = await prisma.attachment.findMany({
    where: {
      OR: [
        { entityType: "DISPATCH", entityId: dispatch.id },
        ...(vehicleIds.length > 0
          ? [{ entityType: "DISPATCH_VEHICLE" as const, entityId: { in: vehicleIds } }]
          : []),
      ],
    },
    orderBy: { createdAt: "asc" },
  });

  return {
    ...dispatch,
    attachments,
    vehicles: dispatch.vehicles.map((vehicle) => ({
      ...vehicle,
      attachments: attachments.filter(
        (file) => file.entityType === "DISPATCH_VEHICLE" && file.entityId === vehicle.id,
      ),
    })),
  };
}

export async function listGoodStockForDispatch(user: SessionUser) {
  const warehouseId = scopedWarehouseId(user);

  return prisma.stockBalance.findMany({
    where: {
      condition: "GOOD",
      bags: { gt: 0 },
      warehouse: {
        isActive: true,
        setupCompletedAt: { not: null },
        ...(warehouseId ? { id: warehouseId } : {}),
      },
    },
    orderBy: [{ warehouseId: "asc" }, { wheatType: "asc" }, { bagWeightKg: "asc" }],
    include: {
      warehouse: { select: { id: true, name: true, code: true } },
    },
  });
}

export async function listRecoveriesForUser(user: SessionUser, warehouseId?: string) {
  const scopedId = resolveListWarehouseId(user, warehouseId);

  const recoveries = await prisma.recovery.findMany({
    where: {
      status: "ACTIVE",
      ...(scopedId ? { warehouseId: scopedId } : {}),
    },
    orderBy: [{ recoveryDate: "desc" }, { createdAt: "desc" }],
    include: {
      warehouse: { select: { id: true, name: true, code: true } },
      createdBy: { select: { name: true } },
      reviewedBy: { select: { name: true } },
    },
  });

  return recoveries.sort((left, right) => {
    const leftNew = left.status === "ACTIVE" && !left.reviewedAt ? 0 : 1;
    const rightNew = right.status === "ACTIVE" && !right.reviewedAt ? 0 : 1;
    if (leftNew !== rightNew) {
      return leftNew - rightNew;
    }
    return right.createdAt.getTime() - left.createdAt.getTime();
  });
}

export async function getRecoveryForUser(user: SessionUser, recoveryId: string) {
  const recovery = await prisma.recovery.findUnique({
    where: { id: recoveryId },
    include: {
      warehouse: {
        select: {
          id: true,
          name: true,
          code: true,
          district: true,
          province: true,
          capacityMt: true,
        },
      },
      createdBy: { select: { name: true, email: true } },
      reviewedBy: { select: { name: true } },
      lines: { orderBy: [{ condition: "asc" }, { bagWeightKg: "asc" }] },
    },
  });

  if (!recovery || recovery.status !== "ACTIVE") {
    return null;
  }

  assertWarehouseAccess(user, recovery.warehouseId);

  const [attachments, stock] = await Promise.all([
    prisma.attachment.findMany({
      where: { entityType: "RECOVERY", entityId: recovery.id },
      orderBy: { createdAt: "asc" },
    }),
    getWarehouseStockOverview(recovery.warehouseId),
  ]);

  const capacityKg = recovery.warehouse.capacityMt
    ? toDecimal(recovery.warehouse.capacityMt).mul(1000)
    : null;

  return {
    ...recovery,
    attachments,
    overCapacity: Boolean(capacityKg && stock.totals.totalKg.gt(capacityKg)),
  };
}

export async function listWarehouseStockLogs(warehouseId?: string) {
  return prisma.auditLog.findMany({
    where: {
      entityType: "warehouse_stock",
      action: "UPDATE",
      ...(warehouseId ? { entityId: warehouseId } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 300,
    include: { user: { select: { name: true, email: true } } },
  });
}

export async function countNewRecoveries() {
  return prisma.recovery.count({
    where: { status: "ACTIVE", reviewedAt: null },
  });
}

export async function listRecoveryWarehouses(user: SessionUser) {
  const warehouseId = scopedWarehouseId(user);

  const warehouses = await prisma.warehouse.findMany({
    where: {
      isActive: true,
      setupCompletedAt: { not: null },
      capacityMt: { not: null },
      ...(warehouseId ? { id: warehouseId } : {}),
    },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      code: true,
      district: true,
    },
  });

  return warehouses.map((warehouse) => ({
    id: warehouse.id,
    name: warehouse.name,
    code: warehouse.code,
    district: warehouse.district,
  }));
}

export async function listComplaintsForUser(user: SessionUser, warehouseId?: string) {
  const scopedId = resolveListWarehouseId(user, warehouseId);

  return prisma.complaint.findMany({
    where: scopedId ? { warehouseId: scopedId } : undefined,
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    include: {
      warehouse: { select: { id: true, name: true, code: true } },
      raisedBy: { select: { name: true } },
    },
  });
}

export async function getComplaintForUser(user: SessionUser, complaintId: string) {
  const complaint = await prisma.complaint.findUnique({
    where: { id: complaintId },
    include: {
      warehouse: { select: { id: true, name: true, code: true } },
      raisedBy: { select: { name: true, email: true } },
      resolvedBy: { select: { name: true } },
      messages: {
        orderBy: { createdAt: "asc" },
        include: { user: { select: { name: true, role: true } } },
      },
    },
  });

  if (!complaint) {
    return null;
  }

  assertWarehouseAccess(user, complaint.warehouseId);

  const attachments = await prisma.attachment.findMany({
    where: { entityType: "COMPLAINT", entityId: complaint.id },
    orderBy: { createdAt: "asc" },
  });

  return { ...complaint, attachments };
}

export async function listComplaintTargets(user: SessionUser) {
  const warehouseId = scopedWarehouseId(user);
  if (!warehouseId && user.role !== "SUPER_ADMIN") {
    return { dispatches: [], recoveries: [], warehouses: [] };
  }

  const warehouseFilter = warehouseId ? { warehouseId } : {};

  const [dispatches, recoveries, warehouses] = await Promise.all([
    prisma.dispatch.findMany({
      where: { ...warehouseFilter, status: "ACTIVE" },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        challanNumber: true,
        warehouseId: true,
        warehouse: { select: { code: true, name: true } },
      },
    }),
    prisma.recovery.findMany({
      where: { ...warehouseFilter, status: "ACTIVE" },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        recoveryNumber: true,
        warehouseId: true,
        warehouse: { select: { code: true, name: true } },
      },
    }),
    prisma.warehouse.findMany({
      where: {
        setupCompletedAt: { not: null },
        ...(warehouseId ? { id: warehouseId } : {}),
      },
      orderBy: { name: "asc" },
      select: { id: true, name: true, code: true },
    }),
  ]);

  return { dispatches, recoveries, warehouses };
}

export async function listSetupReadyWarehouses() {
  return prisma.warehouse.findMany({
    where: { isActive: true, setupCompletedAt: { not: null } },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      code: true,
      district: true,
    },
  });
}

function sumStock(balances: Array<{
  wheatType: "LOCAL" | "IMPORTED";
  condition: "GOOD" | "DAMAGED";
  quantityKg: Prisma.Decimal;
}>) {
  return balances.reduce(
    (acc, balance) => {
      const kg = toDecimal(balance.quantityKg);
      acc.totalKg = acc.totalKg.add(kg);
      if (balance.condition === "DAMAGED") {
        acc.damagedKg = acc.damagedKg.add(kg);
      } else if (balance.wheatType === "LOCAL") {
        acc.localKg = acc.localKg.add(kg);
      } else {
        acc.importedKg = acc.importedKg.add(kg);
      }
      return acc;
    },
    {
      localKg: new Prisma.Decimal(0),
      importedKg: new Prisma.Decimal(0),
      damagedKg: new Prisma.Decimal(0),
      totalKg: new Prisma.Decimal(0),
    },
  );
}

export async function getDashboardStats(user: SessionUser) {
  if (user.role === "ADMIN") {
    if (!user.warehouseId) {
      return null;
    }

    const [
      overview,
      recentDispatches,
      recentStockIns,
      recentRecoveries,
      pendingComplaints,
      dispatchCount,
      recoveryCount,
    ] = await Promise.all([
        getWarehouseStockOverview(user.warehouseId),
        prisma.dispatch.findMany({
          where: { warehouseId: user.warehouseId, status: "ACTIVE" },
          orderBy: [{ dispatchDate: "desc" }, { createdAt: "desc" }],
          take: 5,
          select: {
            id: true,
            challanNumber: true,
            wheatType: true,
            releasedKg: true,
            destinationPlace: true,
            dispatchDate: true,
            createdAt: true,
          },
        }),
        prisma.stockIn.findMany({
          where: { warehouseId: user.warehouseId, status: "ACTIVE" },
          orderBy: { createdAt: "desc" },
          take: 5,
          select: {
            id: true,
            wheatType: true,
            sourceReference: true,
            totalKg: true,
            stockInDate: true,
          },
        }),
        prisma.recovery.findMany({
          where: { warehouseId: user.warehouseId, status: "ACTIVE" },
          orderBy: [{ recoveryDate: "desc" }, { createdAt: "desc" }],
          take: 5,
          select: {
            id: true,
            recoveryNumber: true,
            wheatType: true,
            goodKg: true,
            damagedKg: true,
            reviewedAt: true,
            recoveryDate: true,
            createdAt: true,
          },
        }),
        prisma.complaint.count({
          where: { warehouseId: user.warehouseId, status: "PENDING" },
        }),
        prisma.dispatch.count({
          where: { warehouseId: user.warehouseId, status: "ACTIVE" },
        }),
        prisma.recovery.count({
          where: { warehouseId: user.warehouseId, status: "ACTIVE" },
        }),
      ]);

    return {
      scope: "admin" as const,
      warehouse: overview.warehouse,
      overview,
      recentDispatches,
      recentStockIns,
      recentRecoveries,
      pendingComplaints,
      dispatchCount,
      recoveryCount,
    };
  }

  const [
    warehouses,
    assigned,
    admins,
    inactiveAdmins,
    pendingSetup,
    stockIns,
    dispatches,
    pendingComplaints,
    newRecoveries,
    balances,
    warehouseRows,
    recentDispatches,
    recentComplaints,
    recentRecoveries,
  ] = await Promise.all([
    prisma.warehouse.count(),
    prisma.user.count({
      where: { role: "ADMIN", isActive: true, activeWarehouseId: { not: null } },
    }),
    prisma.user.count({ where: { role: "ADMIN", isActive: true } }),
    prisma.user.count({ where: { role: "ADMIN", isActive: false } }),
    prisma.warehouse.count({ where: { setupCompletedAt: null } }),
    prisma.stockIn.count({ where: { status: "ACTIVE" } }),
    prisma.dispatch.count({ where: { status: "ACTIVE" } }),
    prisma.complaint.count({ where: { status: "PENDING" } }),
    prisma.recovery.count({ where: { status: "ACTIVE", reviewedAt: null } }),
    prisma.stockBalance.findMany({
      select: {
        warehouseId: true,
        wheatType: true,
        condition: true,
        quantityKg: true,
      },
    }),
    prisma.warehouse.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        code: true,
        district: true,
        setupCompletedAt: true,
        capacityMt: true,
        users: {
          where: { role: "ADMIN", activeWarehouseId: { not: null } },
          select: { name: true },
          take: 1,
        },
      },
    }),
    prisma.dispatch.findMany({
      where: { status: "ACTIVE" },
      orderBy: [{ dispatchDate: "desc" }, { createdAt: "desc" }],
      take: 5,
      select: {
        id: true,
        challanNumber: true,
        wheatType: true,
        releasedKg: true,
        dispatchDate: true,
        createdAt: true,
        warehouse: { select: { code: true, name: true } },
      },
    }),
    prisma.complaint.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        status: true,
        targetType: true,
        createdAt: true,
        warehouse: { select: { code: true, name: true } },
        raisedBy: { select: { name: true } },
      },
    }),
    prisma.recovery.findMany({
      where: { status: "ACTIVE" },
      orderBy: [{ recoveryDate: "desc" }, { createdAt: "desc" }],
      take: 8,
      select: {
        id: true,
        recoveryNumber: true,
        wheatType: true,
        goodKg: true,
        damagedKg: true,
        reviewedAt: true,
        recoveryDate: true,
        createdAt: true,
        warehouse: { select: { code: true, name: true } },
        createdBy: { select: { name: true } },
      },
    }),
  ]);

  const stock = sumStock(balances);
  const stockByWarehouse = new Map<string, Prisma.Decimal>();
  for (const balance of balances) {
    const current = stockByWarehouse.get(balance.warehouseId) ?? new Prisma.Decimal(0);
    stockByWarehouse.set(balance.warehouseId, current.add(balance.quantityKg));
  }

  return {
    scope: "super" as const,
    warehouses,
    assigned,
    unassigned: Math.max(warehouses - assigned, 0),
    admins,
    inactiveAdmins,
    pendingSetup,
    stockIns,
    dispatches,
    pendingComplaints,
    newRecoveries,
    stock,
    warehouseRows: warehouseRows.map((warehouse) => ({
      ...warehouse,
      stockKg: stockByWarehouse.get(warehouse.id) ?? new Prisma.Decimal(0),
    })),
    recentDispatches,
    recentComplaints,
    recentRecoveries: recentRecoveries
      .slice()
      .sort((left, right) => {
        const leftNew = left.reviewedAt ? 1 : 0;
        const rightNew = right.reviewedAt ? 1 : 0;
        if (leftNew !== rightNew) {
          return leftNew - rightNew;
        }
        return right.createdAt.getTime() - left.createdAt.getTime();
      })
      .slice(0, 5),
  };
}

export async function listProvinceDispatches(user: SessionUser) {
  if (user.role !== "PROVINCE" || !user.province) {
    return [];
  }

  return prisma.dispatch.findMany({
    where: {
      status: "ACTIVE",
      destinationProvince: user.province,
    },
    orderBy: [{ dispatchDate: "desc" }, { createdAt: "desc" }],
    include: {
      warehouse: { select: { id: true, name: true, code: true } },
      _count: { select: { vehicles: true } },
      receipt: {
        select: {
          receivedKg: true,
          damagedKg: true,
          receivedAt: true,
        },
      },
    },
  });
}

export async function getProvinceDispatch(user: SessionUser, dispatchId: string) {
  if (user.role !== "PROVINCE" || !user.province) {
    return null;
  }

  const dispatch = await prisma.dispatch.findUnique({
    where: { id: dispatchId },
    include: {
      warehouse: { select: { id: true, name: true, code: true } },
      vehicles: { orderBy: { sortOrder: "asc" } },
      receipt: {
        include: {
          receivedBy: { select: { name: true } },
          vehicles: true,
        },
      },
    },
  });

  if (!dispatch || dispatch.status !== "ACTIVE" || dispatch.destinationProvince !== user.province) {
    return null;
  }

  return dispatch;
}
