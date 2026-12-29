import "server-only";
import { prisma } from "@/lib/prisma";
import type { SessionUser } from "@/lib/dal";
import { assertWarehouseAccess, scopedWarehouseId } from "@/lib/dal";
import { Prisma } from "../generated/prisma/client";
import { kgToMt, mtToKg, toDecimal } from "@/lib/decimal";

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

export async function getLatestPasscoReport() {
  return prisma.passcoStockReport.findFirst({
    orderBy: { stockDate: "desc" },
    select: {
      id: true,
      stockDate: true,
      source: true,
      zones: {
        select: {
          warehouseId: true,
          closingLocal: true,
          closingImported: true,
          closingTotal: true,
        },
      },
    },
  });
}

export async function getPasscoStockReport(reportId?: string | null) {
  if (reportId) {
    return prisma.passcoStockReport.findUnique({
      where: { id: reportId },
      include: { zones: passcoZoneInclude },
    });
  }

  return prisma.passcoStockReport.findFirst({
    orderBy: { stockDate: "desc" },
    include: { zones: passcoZoneInclude },
  });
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
  return prisma.passcoZonePosition.findFirst({
    where: {
      warehouseId,
      ...(reportId ? { reportId } : {}),
    },
    orderBy: { report: { stockDate: "desc" } },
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

export async function listDispatchesForUser(user: SessionUser) {
  const warehouseId = scopedWarehouseId(user);

  return prisma.dispatch.findMany({
    where: warehouseId ? { warehouseId } : undefined,
    orderBy: { createdAt: "desc" },
    include: {
      warehouse: { select: { id: true, name: true, code: true } },
      createdBy: { select: { name: true } },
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
    },
  });

  if (!dispatch) {
    return null;
  }

  assertWarehouseAccess(user, dispatch.warehouseId);

  const attachments = await prisma.attachment.findMany({
    where: { entityType: "DISPATCH", entityId: dispatch.id },
    orderBy: { createdAt: "asc" },
  });

  return { ...dispatch, attachments };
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

export async function listRecoveriesForUser(user: SessionUser) {
  const warehouseId = scopedWarehouseId(user);

  const recoveries = await prisma.recovery.findMany({
    where: warehouseId ? { warehouseId } : undefined,
    orderBy: [{ createdAt: "desc" }],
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

  if (!recovery) {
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
      capacityMt: true,
      stockBalances: { select: { quantityKg: true } },
    },
  });

  return warehouses.map((warehouse) => {
    const currentKg = warehouse.stockBalances.reduce(
      (total, balance) => total.add(balance.quantityKg),
      new Prisma.Decimal(0),
    );

    return {
      id: warehouse.id,
      name: warehouse.name,
      code: warehouse.code,
      capacityKg: toDecimal(warehouse.capacityMt ?? 0).mul(1000),
      currentKg,
    };
  });
}

export async function listComplaintsForUser(user: SessionUser) {
  const warehouseId = scopedWarehouseId(user);

  return prisma.complaint.findMany({
    where: warehouseId ? { warehouseId } : undefined,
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
      capacityMt: true,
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
          orderBy: { createdAt: "desc" },
          take: 5,
          select: {
            id: true,
            challanNumber: true,
            wheatType: true,
            releasedKg: true,
            destinationPlace: true,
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
          orderBy: { createdAt: "desc" },
          take: 5,
          select: {
            id: true,
            recoveryNumber: true,
            wheatType: true,
            goodKg: true,
            damagedKg: true,
            reviewedAt: true,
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
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        challanNumber: true,
        wheatType: true,
        releasedKg: true,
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
      orderBy: { createdAt: "desc" },
      take: 8,
      select: {
        id: true,
        recoveryNumber: true,
        wheatType: true,
        goodKg: true,
        damagedKg: true,
        reviewedAt: true,
        createdAt: true,
        warehouse: { select: { code: true, name: true } },
        createdBy: { select: { name: true } },
      },
    }),
  ]);

  const liveStock = sumStock(balances);
  const latestPassco = await getLatestPasscoReport();
  const latestByWarehouse = new Map(
    (latestPassco?.zones ?? [])
      .filter((zone) => zone.warehouseId)
      .map((zone) => [zone.warehouseId as string, zone]),
  );
  const liveByWarehouse = new Map<string, ReturnType<typeof sumStock>>();
  for (const warehouse of warehouseRows) {
    liveByWarehouse.set(
      warehouse.id,
      sumStock(balances.filter((balance) => balance.warehouseId === warehouse.id)),
    );
  }

  const stock = {
    localKg: new Prisma.Decimal(0),
    importedKg: new Prisma.Decimal(0),
    damagedKg: liveStock.damagedKg,
    totalKg: new Prisma.Decimal(0),
  };
  const stockByWarehouse = new Map<string, Prisma.Decimal>();
  for (const warehouse of warehouseRows) {
    const live = liveByWarehouse.get(warehouse.id) ?? sumStock([]);
    const zone = latestByWarehouse.get(warehouse.id);
    const localKg = zone ? mtToKg(zone.closingLocal) : live.localKg;
    const importedKg = zone ? mtToKg(zone.closingImported) : live.importedKg;
    const totalKg = zone ? mtToKg(zone.closingTotal) : live.totalKg;
    stock.localKg = stock.localKg.add(localKg);
    stock.importedKg = stock.importedKg.add(importedKg);
    stock.totalKg = stock.totalKg.add(totalKg);
    stockByWarehouse.set(warehouse.id, totalKg);
  }
  if (warehouseRows.length === 0) {
    stock.localKg = liveStock.localKg;
    stock.importedKg = liveStock.importedKg;
    stock.totalKg = liveStock.totalKg;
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
