import "server-only";
import { prisma } from "@/lib/prisma";
import { scopedWarehouseId, type SessionUser } from "@/lib/dal";
import { formatKarachiDate, formatKarachiDateTime } from "@/lib/datetime";
import { decimalString, kgToMt, toDecimal } from "@/lib/decimal";
import { passcoZoneName } from "@/lib/passco-calc";
import {
  LATEST_STOCK_SOURCE_TYPES,
  applyLatestStockMovements,
  ledgerAfterBaseline,
} from "@/lib/latest-stock";
import { buildPasscoCalculationCheck } from "@/lib/passco-check";
import type { Prisma } from "@/generated/prisma/client";

export const REPORT_TYPES = [
  "current-stock",
  "passco",
  "match",
  "ledger",
  "stock-in",
  "stock-out",
  "recovery",
  "complaints",
  "warehouses",
  "users",
  "audit",
  "full",
] as const;

export type ReportType = (typeof REPORT_TYPES)[number];

export const REPORT_OPTIONS: Array<{
  type: ReportType;
  label: string;
  description: string;
  superAdminOnly?: boolean;
}> = [
  {
    type: "current-stock",
    label: "Current stock",
    description: "Local, imported, and closing stock in metric tons.",
  },
  {
    type: "ledger",
    label: "Stock movement",
    description: "Stock Out, recovery, edit, and void.",
  },
  {
    type: "stock-in",
    label: "Stock In",
    description: "Receipts with bag lines, remarks, and attachments.",
  },
  {
    type: "stock-out",
    label: "Stock Out",
    description: "Dispatch, vehicle, driver, destination, and bags.",
  },
  {
    type: "recovery",
    label: "Recovery",
    description: "Recovered wheat, person details, and review status.",
  },
  {
    type: "complaints",
    label: "Complaints",
    description: "Complaint status, notes, messages, and attachments.",
  },
  {
    type: "warehouses",
    label: "Warehouses",
    description: "Warehouse code, province, district, and admin.",
  },
  {
    type: "users",
    label: "Users / admins",
    description: "Admin accounts, assignment, and last login.",
    superAdminOnly: true,
  },
  {
    type: "audit",
    label: "Audit log",
    description: "Create, update, void, login, and complaint actions.",
    superAdminOnly: true,
  },
  {
    type: "full",
    label: "Full report",
    description: "All allowed reports together in one download.",
  },
];

export type ReportFilters = {
  type: ReportType;
  warehouseId: string | null;
  reportId: string | null;
  from: string;
  to: string;
  wheatType: "LOCAL" | "IMPORTED" | "";
  condition: "GOOD" | "DAMAGED" | "";
  status: "ACTIVE" | "VOIDED" | "";
};

export type ReportColumn = { key: string; label: string };
export type ReportSheet = {
  name: string;
  columns: ReportColumn[];
  rows: Array<Record<string, string>>;
};

export type BuiltReport = {
  type: ReportType;
  title: string;
  description: string;
  scopeLabel: string;
  generatedAt: string;
  sheets: ReportSheet[];
};

type SearchValue = string | string[] | undefined;

function first(value: SearchValue) {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

function isReportType(value: string): value is ReportType {
  return REPORT_TYPES.includes(value as ReportType);
}

export function availableReports(user: SessionUser) {
  return REPORT_OPTIONS.filter(
    (option) => !option.superAdminOnly || user.role === "SUPER_ADMIN",
  );
}

export function parseReportFilters(
  user: SessionUser,
  searchParams: Record<string, SearchValue>,
): ReportFilters {
  const requestedType = first(searchParams.type);
  const allowed = availableReports(user).map((option) => option.type);
  const type = isReportType(requestedType) && allowed.includes(requestedType)
    ? requestedType
    : "current-stock";

  const wheatType = first(searchParams.wheatType);
  const condition = first(searchParams.condition);
  const status = first(searchParams.status);
  const scoped = scopedWarehouseId(
    user,
    user.role === "SUPER_ADMIN" ? first(searchParams.warehouseId) || null : null,
  );

  return {
    type,
    warehouseId: scoped,
    reportId: first(searchParams.reportId) || null,
    from: first(searchParams.from),
    to: first(searchParams.to),
    wheatType: wheatType === "LOCAL" || wheatType === "IMPORTED" ? wheatType : "",
    condition: condition === "GOOD" || condition === "DAMAGED" ? condition : "",
    status: status === "ACTIVE" || status === "VOIDED" ? status : "",
  };
}

export function reportQuery(filters: ReportFilters, extra?: Record<string, string>) {
  const params = new URLSearchParams();
  params.set("type", filters.type);
  if (filters.warehouseId) params.set("warehouseId", filters.warehouseId);
  if (filters.reportId) params.set("reportId", filters.reportId);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (filters.wheatType) params.set("wheatType", filters.wheatType);
  if (filters.condition) params.set("condition", filters.condition);
  if (filters.status) params.set("status", filters.status);
  if (extra) {
    for (const [key, value] of Object.entries(extra)) {
      params.set(key, value);
    }
  }
  return params.toString();
}

function mt(kg: Prisma.Decimal | string | number) {
  return decimalString(kgToMt(kg));
}

function kg(value: Prisma.Decimal | string | number) {
  return decimalString(value);
}

function wheatLabel(value: string) {
  return value === "LOCAL" ? "Local" : "Imported";
}

function conditionLabel(value: string) {
  return value === "GOOD" ? "Good" : "Damaged";
}

function jsonText(value: unknown) {
  if (value == null) return "";
  return typeof value === "string" ? value : JSON.stringify(value);
}

function dayStart(value: string) {
  return new Date(`${value}T00:00:00+05:00`);
}

function dayEnd(value: string) {
  return new Date(`${value}T23:59:59.999+05:00`);
}

function dateRange(filters: ReportFilters) {
  if (!filters.from && !filters.to) return undefined;
  return {
    ...(filters.from ? { gte: dayStart(filters.from) } : {}),
    ...(filters.to ? { lte: dayEnd(filters.to) } : {}),
  };
}

function dateOnlyRange(filters: ReportFilters) {
  if (!filters.from && !filters.to) return undefined;
  return {
    ...(filters.from ? { gte: new Date(`${filters.from}T00:00:00.000Z`) } : {}),
    ...(filters.to ? { lte: new Date(`${filters.to}T00:00:00.000Z`) } : {}),
  };
}

function warehouseWhere(filters: ReportFilters) {
  return filters.warehouseId ? { warehouseId: filters.warehouseId } : {};
}

function sheet(name: string, columns: ReportColumn[], rows: Array<Record<string, string>>): ReportSheet {
  return { name, columns, rows };
}

async function attachmentCounts(
  entityType: "STOCK_IN" | "DISPATCH" | "DISPATCH_VEHICLE" | "RECOVERY" | "COMPLAINT",
  ids: string[],
) {
  if (ids.length === 0) return new Map<string, { count: number; names: string }>();

  const attachments = await prisma.attachment.findMany({
    where: { entityType, entityId: { in: ids } },
    select: { entityId: true, originalName: true },
    orderBy: { createdAt: "asc" },
  });

  const map = new Map<string, { count: number; names: string[] }>();
  for (const attachment of attachments) {
    const current = map.get(attachment.entityId) ?? { count: 0, names: [] };
    current.count += 1;
    current.names.push(attachment.originalName);
    map.set(attachment.entityId, current);
  }

  return new Map(
    [...map.entries()].map(([id, value]) => [
      id,
      { count: value.count, names: value.names.join("; ") },
    ]),
  );
}

async function loadWarehouses(filters: ReportFilters) {
  return prisma.warehouse.findMany({
    where: filters.warehouseId ? { id: filters.warehouseId } : undefined,
    orderBy: { name: "asc" },
    include: {
      users: {
        where: { role: "ADMIN", activeWarehouseId: { not: null } },
        select: { name: true, email: true, isActive: true },
      },
      stockBalances: {
        orderBy: [{ wheatType: "asc" }, { condition: "asc" }, { bagWeightKg: "asc" }],
      },
    },
  });
}

function stockTotals(
  balances: Array<{
    wheatType: "LOCAL" | "IMPORTED";
    condition: "GOOD" | "DAMAGED";
    quantityKg: Prisma.Decimal;
  }>,
) {
  return balances.reduce(
    (acc, balance) => {
      const quantity = toDecimal(balance.quantityKg);
      acc.totalKg = acc.totalKg.add(quantity);
      if (balance.condition === "DAMAGED") acc.damagedKg = acc.damagedKg.add(quantity);
      else if (balance.wheatType === "LOCAL") acc.localKg = acc.localKg.add(quantity);
      else acc.importedKg = acc.importedKg.add(quantity);
      return acc;
    },
    {
      localKg: toDecimal(0),
      importedKg: toDecimal(0),
      damagedKg: toDecimal(0),
      totalKg: toDecimal(0),
    },
  );
}

async function buildCurrentStock(filters: ReportFilters): Promise<ReportSheet[]> {
  const warehouses = await loadWarehouses(filters);
  const canonical = await prisma.passcoStockReport.findFirst({
    orderBy: { stockDate: "asc" },
    include: { zones: true },
  });
  const storedZones = canonical?.zones ?? [];
  const warehouseIds = warehouses.map((warehouse) => warehouse.id);
  const earliestBaseline = storedZones.reduce<Date | null>((earliest, zone) => {
    if (!earliest || zone.updatedAt < earliest) {
      return zone.updatedAt;
    }
    return earliest;
  }, null);
  const ledgerRows =
    warehouseIds.length === 0
      ? []
      : await prisma.stockLedger.findMany({
          where: {
            warehouseId: { in: warehouseIds },
            sourceType: { in: [...LATEST_STOCK_SOURCE_TYPES] },
            ...(earliestBaseline ? { createdAt: { gt: earliestBaseline } } : {}),
          },
          select: {
            warehouseId: true,
            createdAt: true,
            sourceType: true,
            wheatType: true,
            condition: true,
            kgDelta: true,
          },
        });
  const zones = new Map(
    storedZones.map((zone) => [
      zone.warehouseId,
      zone.warehouseId
        ? applyLatestStockMovements(
            zone,
            ledgerAfterBaseline(ledgerRows, zone.warehouseId, zone.updatedAt),
          )
        : zone,
    ]),
  );
  const summaryRows: Array<Record<string, string>> = [];
  const positionRows: Array<Record<string, string>> = [];

  for (const warehouse of warehouses) {
    const balances = warehouse.stockBalances.filter((balance) => {
      if (filters.wheatType && balance.wheatType !== filters.wheatType) return false;
      if (filters.condition && balance.condition !== filters.condition) return false;
      return true;
    });
    const totals = stockTotals(balances);
    const zone = zones.get(warehouse.id);
    const localMt = mt(totals.localKg);
    const importedMt = mt(totals.importedKg);
    const closingMt = mt(totals.localKg.add(totals.importedKg));

    summaryRows.push({
      warehouseCode: warehouse.code,
      warehouseName: zone?.zone ?? warehouse.district,
      province: warehouse.province,
      district: warehouse.district,
      localMt,
      importedMt,
      closingMt,
      damagedMt: totals.damagedKg.gt(0) ? mt(totals.damagedKg) : "",
    });

    if (!zone) {
      continue;
    }

    const heads: Array<[string, string, string, string]> = [
      ["Opening", decimalString(zone.openingLocal), decimalString(zone.openingImported), decimalString(zone.openingTotal)],
      ["Shortage / theft", decimalString(zone.shortageTheftLocal), decimalString(zone.shortageTheftImported), decimalString(zone.shortageTheftTotal)],
      ["Damaged PCSIR unfit", decimalString(zone.damagedPcsirUnfitLocal), decimalString(zone.damagedPcsirUnfitImported), decimalString(zone.damagedPcsirUnfitTotal)],
      ["Damaged flood", decimalString(zone.damagedFloodLocal), decimalString(zone.damagedFloodImported), decimalString(zone.damagedFloodTotal)],
      ["Deteriorated", decimalString(zone.deterioratedLocal), decimalString(zone.deterioratedImported), decimalString(zone.deterioratedTotal)],
      ["Total losses", decimalString(zone.totalLossesLocal), decimalString(zone.totalLossesImported), decimalString(zone.totalLossesTotal)],
      ["Dispatch", decimalString(zone.dispatchLocal), decimalString(zone.dispatchImported), decimalString(zone.dispatchTotal)],
      ["Closing", localMt, importedMt, closingMt],
    ];

    for (const [head, local, imported, total] of heads) {
      positionRows.push({
        warehouseCode: warehouse.code,
        warehouseName: zone.zone,
        head,
        local,
        imported,
        total,
      });
    }
  }

  return [
    sheet(
      "Current stock",
      [
        { key: "warehouseCode", label: "Code" },
        { key: "warehouseName", label: "Warehouse" },
        { key: "province", label: "Province" },
        { key: "district", label: "District" },
        { key: "localMt", label: "Local MT" },
        { key: "importedMt", label: "Imported MT" },
        { key: "closingMt", label: "Closing MT" },
        { key: "damagedMt", label: "Damaged MT" },
      ],
      summaryRows,
    ),
    sheet(
      "Warehouse stock",
      [
        { key: "warehouseCode", label: "Code" },
        { key: "warehouseName", label: "Warehouse" },
        { key: "head", label: "Head" },
        { key: "local", label: "Local MT" },
        { key: "imported", label: "Imported MT" },
        { key: "total", label: "Total MT" },
      ],
      positionRows,
    ),
  ];
}

async function resolvePasscoReportId(filters: ReportFilters) {
  const canonical = await prisma.passcoStockReport.findFirst({
    orderBy: { stockDate: "asc" },
    select: { id: true },
  });
  if (filters.reportId && filters.reportId === canonical?.id) {
    return filters.reportId;
  }
  return canonical?.id ?? null;
}

async function buildPassco(filters: ReportFilters): Promise<ReportSheet[]> {
  const reportId = await resolvePasscoReportId(filters);
  const report = reportId
    ? await prisma.passcoStockReport.findUnique({
        where: { id: reportId },
        include: {
          zones: {
            where: filters.warehouseId ? { warehouseId: filters.warehouseId } : undefined,
            orderBy: { srNo: "asc" },
            include: { warehouse: { select: { code: true, name: true } } },
          },
        },
      })
    : null;

  if (!report) {
    return [sheet("PASSCO report", [{ key: "message", label: "Message" }], [{ message: "No PASSCO report is stored." }])];
  }

  const headerRows = [
    {
      source: report.source,
      stockDate: formatKarachiDate(report.stockDate),
      openingFrom: formatKarachiDate(report.openingCarriedFrom),
      unit: "Metric ton",
      totalLossesFormula: report.totalLossesFormula,
      closingFormula: report.closingFormula,
    },
  ];

  const zoneRows = report.zones.map((zone) => {
    const check = buildPasscoCalculationCheck(zone);
    return {
      srNo: String(zone.srNo),
      zone: zone.zone,
      warehouseCode: zone.warehouse?.code ?? "",
      warehouseName: zone.warehouse?.name ?? "",
      openingLocal: decimalString(zone.openingLocal),
      openingImported: decimalString(zone.openingImported),
      openingTotal: decimalString(zone.openingTotal),
      shortageLocal: decimalString(zone.shortageTheftLocal),
      shortageImported: decimalString(zone.shortageTheftImported),
      shortageTotal: decimalString(zone.shortageTheftTotal),
      pcsirLocal: decimalString(zone.damagedPcsirUnfitLocal),
      pcsirImported: decimalString(zone.damagedPcsirUnfitImported),
      pcsirTotal: decimalString(zone.damagedPcsirUnfitTotal),
      floodLocal: decimalString(zone.damagedFloodLocal),
      floodImported: decimalString(zone.damagedFloodImported),
      floodTotal: decimalString(zone.damagedFloodTotal),
      deterioratedLocal: decimalString(zone.deterioratedLocal),
      deterioratedImported: decimalString(zone.deterioratedImported),
      deterioratedTotal: decimalString(zone.deterioratedTotal),
      lossesLocal: decimalString(zone.totalLossesLocal),
      lossesImported: decimalString(zone.totalLossesImported),
      lossesTotal: decimalString(zone.totalLossesTotal),
      dispatchLocal: decimalString(zone.dispatchLocal),
      dispatchImported: decimalString(zone.dispatchImported),
      dispatchTotal: decimalString(zone.dispatchTotal),
      closingLocal: decimalString(zone.closingLocal),
      closingImported: decimalString(zone.closingImported),
      closingTotal: decimalString(zone.closingTotal),
      lossesCheck: check.losses.map((line) => `${line.side}: ${line.expression} = ${line.calculated}`).join(" | "),
      closingCheck: check.closing.map((line) => `${line.side}: ${line.expression} = ${line.calculated}`).join(" | "),
      formulaMatch: check.allMatch ? "Match" : "Mismatch",
    };
  });

  const sheets = [
    sheet(
      "PASSCO header",
      [
        { key: "source", label: "Source" },
        { key: "stockDate", label: "Stock date" },
        { key: "openingFrom", label: "Opening from" },
        { key: "unit", label: "Unit" },
        { key: "totalLossesFormula", label: "Total losses formula" },
        { key: "closingFormula", label: "Closing formula" },
      ],
      headerRows,
    ),
    sheet(
      "PASSCO zones",
      [
        { key: "srNo", label: "Sr" },
        { key: "zone", label: "Zone" },
        { key: "warehouseCode", label: "Code" },
        { key: "warehouseName", label: "Warehouse" },
        { key: "openingLocal", label: "Opening local" },
        { key: "openingImported", label: "Opening imported" },
        { key: "openingTotal", label: "Opening total" },
        { key: "shortageLocal", label: "Shortage local" },
        { key: "shortageImported", label: "Shortage imported" },
        { key: "shortageTotal", label: "Shortage total" },
        { key: "pcsirLocal", label: "PCSIR local" },
        { key: "pcsirImported", label: "PCSIR imported" },
        { key: "pcsirTotal", label: "PCSIR total" },
        { key: "floodLocal", label: "Flood local" },
        { key: "floodImported", label: "Flood imported" },
        { key: "floodTotal", label: "Flood total" },
        { key: "deterioratedLocal", label: "Deteriorated local" },
        { key: "deterioratedImported", label: "Deteriorated imported" },
        { key: "deterioratedTotal", label: "Deteriorated total" },
        { key: "lossesLocal", label: "Losses local" },
        { key: "lossesImported", label: "Losses imported" },
        { key: "lossesTotal", label: "Losses total" },
        { key: "dispatchLocal", label: "Dispatch local" },
        { key: "dispatchImported", label: "Dispatch imported" },
        { key: "dispatchTotal", label: "Dispatch total" },
        { key: "closingLocal", label: "Closing local" },
        { key: "closingImported", label: "Closing imported" },
        { key: "closingTotal", label: "Closing total" },
        { key: "lossesCheck", label: "Losses calculation" },
        { key: "closingCheck", label: "Closing calculation" },
        { key: "formulaMatch", label: "Formula match" },
      ],
      zoneRows,
    ),
  ];

  if (!filters.warehouseId) {
    const check = buildPasscoCalculationCheck(report);
    sheets.push(
      sheet(
        "PASSCO grand total",
        [
          { key: "openingLocal", label: "Opening local" },
          { key: "openingImported", label: "Opening imported" },
          { key: "openingTotal", label: "Opening total" },
          { key: "lossesTotal", label: "Losses total" },
          { key: "dispatchTotal", label: "Dispatch total" },
          { key: "closingLocal", label: "Closing local" },
          { key: "closingImported", label: "Closing imported" },
          { key: "closingTotal", label: "Closing total" },
          { key: "formulaMatch", label: "Formula match" },
        ],
        [
          {
            openingLocal: decimalString(report.openingLocal),
            openingImported: decimalString(report.openingImported),
            openingTotal: decimalString(report.openingTotal),
            lossesTotal: decimalString(report.totalLossesTotal),
            dispatchTotal: decimalString(report.dispatchTotal),
            closingLocal: decimalString(report.closingLocal),
            closingImported: decimalString(report.closingImported),
            closingTotal: decimalString(report.closingTotal),
            formulaMatch: check.allMatch ? "Match" : "Mismatch",
          },
        ],
      ),
    );
  }

  return sheets;
}

async function buildMatch(filters: ReportFilters): Promise<ReportSheet[]> {
  const reportId = await resolvePasscoReportId(filters);
  const [warehouses, zones] = await Promise.all([
    loadWarehouses(filters),
    prisma.passcoZonePosition.findMany({
      where: {
        ...(reportId ? { reportId } : { reportId: "__none__" }),
        ...(filters.warehouseId ? { warehouseId: filters.warehouseId } : {}),
      },
      include: { warehouse: { select: { code: true, name: true } } },
    }),
  ]);

  const zoneByWarehouse = new Map(zones.map((zone) => [zone.warehouseId, zone]));

  const rows = warehouses.map((warehouse) => {
    const totals = stockTotals(warehouse.stockBalances);
    const zone = zoneByWarehouse.get(warehouse.id);
    const currentLocal = mt(totals.localKg);
    const currentImported = mt(totals.importedKg);
    const currentTotal = mt(totals.totalKg);
    const closingLocal = zone ? decimalString(zone.closingLocal) : "";
    const closingImported = zone ? decimalString(zone.closingImported) : "";
    const closingTotal = zone ? decimalString(zone.closingTotal) : "";

    return {
      warehouseCode: warehouse.code,
      warehouseName: warehouse.name,
      currentLocalMt: currentLocal,
      passcoClosingLocal: closingLocal,
      localMatch: zone && currentLocal === closingLocal ? "Match" : "Mismatch",
      currentImportedMt: currentImported,
      passcoClosingImported: closingImported,
      importedMatch: zone && currentImported === closingImported ? "Match" : "Mismatch",
      currentDamagedMt: mt(totals.damagedKg),
      currentTotalMt: currentTotal,
      passcoClosingTotal: closingTotal,
      totalMatch: zone && currentTotal === closingTotal ? "Match" : "Mismatch",
    };
  });

  return [
    sheet(
      "Current vs PASSCO",
      [
        { key: "warehouseCode", label: "Code" },
        { key: "warehouseName", label: "Warehouse" },
        { key: "currentLocalMt", label: "Current local MT" },
        { key: "passcoClosingLocal", label: "PASSCO closing local" },
        { key: "localMatch", label: "Local match" },
        { key: "currentImportedMt", label: "Current imported MT" },
        { key: "passcoClosingImported", label: "PASSCO closing imported" },
        { key: "importedMatch", label: "Imported match" },
        { key: "currentDamagedMt", label: "Current damaged MT" },
        { key: "currentTotalMt", label: "Current total MT" },
        { key: "passcoClosingTotal", label: "PASSCO closing total" },
        { key: "totalMatch", label: "Total match" },
      ],
      rows,
    ),
  ];
}

async function buildLedger(filters: ReportFilters): Promise<ReportSheet[]> {
  const entries = await prisma.stockLedger.findMany({
    where: {
      ...warehouseWhere(filters),
      sourceType: { not: "OPENING_STOCK" },
      ...(filters.wheatType ? { wheatType: filters.wheatType } : {}),
      ...(filters.condition ? { condition: filters.condition } : {}),
      ...(dateRange(filters) ? { createdAt: dateRange(filters) } : {}),
    },
    orderBy: { createdAt: "desc" },
    include: {
      warehouse: { select: { code: true, name: true } },
      user: { select: { name: true } },
    },
  });

  return [
    sheet(
      "Stock movement",
      [
        { key: "time", label: "Time" },
        { key: "warehouseCode", label: "Code" },
        { key: "warehouseName", label: "Warehouse" },
        { key: "source", label: "Source" },
        { key: "sourceId", label: "Source ID" },
        { key: "wheatType", label: "Type" },
        { key: "condition", label: "Condition" },
        { key: "mtDelta", label: "MT change" },
        { key: "user", label: "User" },
      ],
      entries.map((entry) => ({
        time: formatKarachiDateTime(entry.createdAt),
        warehouseCode: entry.warehouse.code,
        warehouseName: entry.warehouse.name,
        source: entry.sourceType.replaceAll("_", " "),
        sourceId: entry.sourceId,
        wheatType: wheatLabel(entry.wheatType),
        condition: conditionLabel(entry.condition),
        mtDelta: mt(entry.kgDelta),
        user: entry.user.name,
      })),
    ),
  ];
}

async function buildStockIn(filters: ReportFilters): Promise<ReportSheet[]> {
  const records = await prisma.stockIn.findMany({
    where: {
      ...warehouseWhere(filters),
      ...(filters.wheatType ? { wheatType: filters.wheatType } : {}),
      ...(filters.status ? { status: filters.status } : {}),
      ...(dateOnlyRange(filters) ? { stockInDate: dateOnlyRange(filters) } : {}),
    },
    orderBy: [{ stockInDate: "desc" }, { createdAt: "desc" }],
    include: {
      warehouse: { select: { code: true, name: true } },
      createdBy: { select: { name: true } },
      voidedBy: { select: { name: true } },
      lines: { orderBy: { bagWeightKg: "asc" } },
    },
  });
  const files = await attachmentCounts("STOCK_IN", records.map((record) => record.id));

  const rows = records.flatMap((record) => {
    const attachment = files.get(record.id);
    const base = {
      date: formatKarachiDate(record.stockInDate),
      warehouseCode: record.warehouse.code,
      warehouseName: record.warehouse.name,
      wheatType: wheatLabel(record.wheatType),
      reference: record.sourceReference,
      remarks: record.remarks ?? "",
      totalBags: String(record.totalBags),
      totalKg: kg(record.totalKg),
      totalMt: mt(record.totalKg),
      status: record.status,
      createdBy: record.createdBy.name,
      createdAt: formatKarachiDateTime(record.createdAt),
      voidedBy: record.voidedBy?.name ?? "",
      voidedAt: record.voidedAt ? formatKarachiDateTime(record.voidedAt) : "",
      voidReason: record.voidReason ?? "",
      attachmentCount: String(attachment?.count ?? 0),
      attachmentNames: attachment?.names ?? "",
    };

    if (record.lines.length === 0) {
      return [{ ...base, bagWeightKg: "", lineBags: "", lineKg: "", lineMt: "" }];
    }

    return record.lines.map((line) => ({
      ...base,
      bagWeightKg: kg(line.bagWeightKg),
      lineBags: String(line.numberOfBags),
      lineKg: kg(line.totalKg),
      lineMt: mt(line.totalKg),
    }));
  });

  return [
    sheet(
      "Stock In",
      [
        { key: "date", label: "Date" },
        { key: "warehouseCode", label: "Code" },
        { key: "warehouseName", label: "Warehouse" },
        { key: "wheatType", label: "Type" },
        { key: "reference", label: "Reference" },
        { key: "remarks", label: "Remarks" },
        { key: "bagWeightKg", label: "Bag weight kg" },
        { key: "lineBags", label: "Line bags" },
        { key: "lineKg", label: "Line kg" },
        { key: "lineMt", label: "Line MT" },
        { key: "totalBags", label: "Total bags" },
        { key: "totalKg", label: "Total kg" },
        { key: "totalMt", label: "Total MT" },
        { key: "status", label: "Status" },
        { key: "createdBy", label: "Created by" },
        { key: "createdAt", label: "Created at" },
        { key: "voidedBy", label: "Voided by" },
        { key: "voidedAt", label: "Voided at" },
        { key: "voidReason", label: "Void reason" },
        { key: "attachmentCount", label: "Attachments" },
        { key: "attachmentNames", label: "Attachment names" },
      ],
      rows,
    ),
  ];
}

async function buildStockOut(filters: ReportFilters): Promise<ReportSheet[]> {
  const records = await prisma.dispatch.findMany({
    where: {
      ...warehouseWhere(filters),
      ...(filters.wheatType ? { wheatType: filters.wheatType } : {}),
      ...(filters.status ? { status: filters.status } : {}),
      ...(dateOnlyRange(filters) ? { dispatchDate: dateOnlyRange(filters) } : {}),
    },
    orderBy: [{ dispatchDate: "desc" }, { createdAt: "desc" }],
    include: {
      warehouse: { select: { code: true, name: true } },
      createdBy: { select: { name: true } },
      voidedBy: { select: { name: true } },
      lines: { orderBy: { bagWeightKg: "asc" } },
      vehicles: { orderBy: { sortOrder: "asc" } },
      receipt: {
        include: {
          vehicles: true,
        },
      },
    },
  });
  const files = await attachmentCounts("DISPATCH", records.map((record) => record.id));
  const vehicleFiles = await attachmentCounts(
    "DISPATCH_VEHICLE",
    records.flatMap((record) => record.vehicles.map((vehicle) => vehicle.id)),
  );

  const rows = records.flatMap((record) => {
    const vehicles =
      record.vehicles.length > 0
        ? record.vehicles
        : [
            {
              id: record.id,
              sortOrder: 1,
              quantityKg: record.releasedKg,
              vehicleRegistration: record.vehicleRegistration,
              vehicleType: record.vehicleType,
              transporter: record.transporter,
              driverName: record.driverName,
              driverCnic: record.driverCnic,
              driverPhone: record.driverPhone,
              licenceNumber: record.licenceNumber,
              licenceExpiry: record.licenceExpiry,
              plateVisibleConfirmed: record.plateVisibleConfirmed,
            },
          ];

    return vehicles.map((vehicle) => {
      const attachment = vehicleFiles.get(vehicle.id) ?? files.get(record.id);
      const receiptLine = record.receipt?.vehicles.find((line) => line.dispatchVehicleId === vehicle.id);
      return {
        dispatchDate: formatKarachiDate(record.dispatchDate),
        createdAt: formatKarachiDateTime(record.createdAt),
        challan: record.challanNumber,
        warehouseCode: record.warehouse.code,
        warehouseName: record.warehouse.name,
        wheatType: wheatLabel(record.wheatType),
        releasedKg: kg(record.releasedKg),
        vehicleCount: String(vehicles.length),
        requestReference: record.requestReference ?? "",
        requestDate: record.requestDate ? formatKarachiDate(record.requestDate) : "",
        destinationPlace: record.destinationPlace,
        destinationProvince: record.destinationProvince,
        destinationDistrict: record.destinationDistrict,
        destinationAddress: record.destinationAddress,
        receiverName: record.receiverName,
        receiverPhone: record.receiverPhone,
        vehicleNumber: String(vehicle.sortOrder),
        vehicleQuantityKg: kg(vehicle.quantityKg),
        vehicleReceivedKg: receiptLine ? kg(receiptLine.receivedKg) : "",
        vehicleDamagedKg: receiptLine ? kg(receiptLine.damagedKg) : "",
        receiptReason: receiptLine?.reason ?? "",
        receiptStatus: record.receipt
          ? Number(record.receipt.receivedKg.toString()) === Number(record.releasedKg.toString()) &&
            Number(record.receipt.damagedKg.toString()) === 0
            ? "Received"
            : "Received with difference"
          : record.destinationProvince
            ? "In transit"
            : "Province not set",
        receivedKg: record.receipt ? kg(record.receipt.receivedKg) : "",
        damagedKg: record.receipt ? kg(record.receipt.damagedKg) : "",
        vehicleRegistration: vehicle.vehicleRegistration,
        vehicleType: vehicle.vehicleType,
        transporter: vehicle.transporter,
        driverName: vehicle.driverName,
        driverCnic: vehicle.driverCnic,
        driverPhone: vehicle.driverPhone,
        licenceNumber: vehicle.licenceNumber,
        licenceExpiry: vehicle.licenceExpiry ? formatKarachiDate(vehicle.licenceExpiry) : "",
        plateVisible: vehicle.plateVisibleConfirmed ? "Yes" : "No",
        totalBags: String(record.totalBags),
        status: record.status,
        createdBy: record.createdBy.name,
        voidedBy: record.voidedBy?.name ?? "",
        voidedAt: record.voidedAt ? formatKarachiDateTime(record.voidedAt) : "",
        voidReason: record.voidReason ?? "",
        attachmentCount: String(attachment?.count ?? 0),
        attachmentNames: attachment?.names ?? "",
      };
    });
  });

  return [
    sheet(
      "Stock Out",
      [
        { key: "dispatchDate", label: "Stock Out date" },
        { key: "createdAt", label: "Created at" },
        { key: "challan", label: "Challan" },
        { key: "warehouseCode", label: "Code" },
        { key: "warehouseName", label: "Warehouse" },
        { key: "wheatType", label: "Type" },
        { key: "releasedKg", label: "Released kg" },
        { key: "receivedKg", label: "Received kg" },
        { key: "damagedKg", label: "Damaged kg" },
        { key: "receiptStatus", label: "Receipt status" },
        { key: "vehicleCount", label: "Vehicles" },
        { key: "requestReference", label: "Request reference" },
        { key: "requestDate", label: "Request date" },
        { key: "destinationPlace", label: "Destination" },
        { key: "destinationProvince", label: "Dest. province" },
        { key: "destinationDistrict", label: "Dest. district" },
        { key: "destinationAddress", label: "Dest. address" },
        { key: "receiverName", label: "Receiver" },
        { key: "receiverPhone", label: "Receiver phone" },
        { key: "vehicleNumber", label: "Vehicle no." },
        { key: "vehicleQuantityKg", label: "Vehicle kg" },
        { key: "vehicleReceivedKg", label: "Vehicle received kg" },
        { key: "vehicleDamagedKg", label: "Vehicle damaged kg" },
        { key: "receiptReason", label: "Receipt reason" },
        { key: "vehicleRegistration", label: "Vehicle" },
        { key: "vehicleType", label: "Vehicle type" },
        { key: "transporter", label: "Transporter" },
        { key: "driverName", label: "Driver" },
        { key: "driverCnic", label: "Driver CNIC" },
        { key: "driverPhone", label: "Driver phone" },
        { key: "licenceNumber", label: "Licence" },
        { key: "licenceExpiry", label: "Licence expiry" },
        { key: "plateVisible", label: "Plate visible" },
        { key: "totalBags", label: "Total bags" },
        { key: "status", label: "Status" },
        { key: "createdBy", label: "Created by" },
        { key: "voidedBy", label: "Voided by" },
        { key: "voidedAt", label: "Voided at" },
        { key: "voidReason", label: "Void reason" },
        { key: "attachmentCount", label: "Attachments" },
        { key: "attachmentNames", label: "Attachment names" },
      ],
      rows,
    ),
  ];
}

async function buildRecovery(filters: ReportFilters): Promise<ReportSheet[]> {
  const records = await prisma.recovery.findMany({
    where: {
      ...warehouseWhere(filters),
      ...(filters.wheatType ? { wheatType: filters.wheatType } : {}),
      ...(filters.status ? { status: filters.status } : {}),
      ...(dateOnlyRange(filters) ? { recoveryDate: dateOnlyRange(filters) } : {}),
    },
    orderBy: [{ recoveryDate: "desc" }, { createdAt: "desc" }],
    include: {
      warehouse: { select: { code: true, name: true } },
      createdBy: { select: { name: true } },
      reviewedBy: { select: { name: true } },
      voidedBy: { select: { name: true } },
      lines: { orderBy: [{ condition: "asc" }, { bagWeightKg: "asc" }] },
    },
  });
  const files = await attachmentCounts("RECOVERY", records.map((record) => record.id));

  const rows = records.flatMap((record) => {
    const attachment = files.get(record.id);
    const base = {
      date: formatKarachiDate(record.recoveryDate),
      recoveryNumber: record.recoveryNumber,
      warehouseCode: record.warehouse.code,
      warehouseName: record.warehouse.name,
      wheatType: wheatLabel(record.wheatType),
      recoveredFrom: record.recoveredFromName,
      fatherName: record.recoveredFromFather,
      cnic: record.recoveredFromCnic,
      phone: record.recoveredFromPhone,
      address: record.recoveredFromAddress,
      place: record.place,
      reason: record.reason,
      firCaseNumber: record.firCaseNumber ?? "",
      officer: record.recoveringOfficerName,
      remarks: record.remarks ?? "",
      goodBags: String(record.goodBags),
      goodKg: kg(record.goodKg),
      damagedBags: String(record.damagedBags),
      damagedKg: kg(record.damagedKg),
      status: record.status,
      reviewedBy: record.reviewedBy?.name ?? "",
      reviewedAt: record.reviewedAt ? formatKarachiDateTime(record.reviewedAt) : "",
      createdBy: record.createdBy.name,
      createdAt: formatKarachiDateTime(record.createdAt),
      voidedBy: record.voidedBy?.name ?? "",
      voidedAt: record.voidedAt ? formatKarachiDateTime(record.voidedAt) : "",
      voidReason: record.voidReason ?? "",
      attachmentCount: String(attachment?.count ?? 0),
      attachmentNames: attachment?.names ?? "",
    };

    const lines = filters.condition
      ? record.lines.filter((line) => line.condition === filters.condition)
      : record.lines;

    if (lines.length === 0) {
      return [{ ...base, condition: "", bagWeightKg: "", lineBags: "", lineKg: "" }];
    }

    return lines.map((line) => ({
      ...base,
      condition: conditionLabel(line.condition),
      bagWeightKg: kg(line.bagWeightKg),
      lineBags: String(line.numberOfBags),
      lineKg: kg(line.totalKg),
    }));
  });

  return [
    sheet(
      "Recovery",
      [
        { key: "date", label: "Date" },
        { key: "recoveryNumber", label: "Recovery no." },
        { key: "warehouseCode", label: "Code" },
        { key: "warehouseName", label: "Warehouse" },
        { key: "wheatType", label: "Type" },
        { key: "recoveredFrom", label: "Recovered from" },
        { key: "fatherName", label: "Father name" },
        { key: "cnic", label: "CNIC" },
        { key: "phone", label: "Phone" },
        { key: "address", label: "Address" },
        { key: "place", label: "Place" },
        { key: "reason", label: "Reason" },
        { key: "firCaseNumber", label: "FIR / case" },
        { key: "officer", label: "Officer" },
        { key: "remarks", label: "Remarks" },
        { key: "condition", label: "Condition" },
        { key: "bagWeightKg", label: "Bag weight kg" },
        { key: "lineBags", label: "Line bags" },
        { key: "lineKg", label: "Line kg" },
        { key: "goodBags", label: "Good bags" },
        { key: "goodKg", label: "Good kg" },
        { key: "damagedBags", label: "Damaged bags" },
        { key: "damagedKg", label: "Damaged kg" },
        { key: "status", label: "Status" },
        { key: "reviewedBy", label: "Reviewed by" },
        { key: "reviewedAt", label: "Reviewed at" },
        { key: "createdBy", label: "Created by" },
        { key: "createdAt", label: "Created at" },
        { key: "voidedBy", label: "Voided by" },
        { key: "voidedAt", label: "Voided at" },
        { key: "voidReason", label: "Void reason" },
        { key: "attachmentCount", label: "Attachments" },
        { key: "attachmentNames", label: "Attachment names" },
      ],
      rows,
    ),
  ];
}

async function buildComplaints(filters: ReportFilters): Promise<ReportSheet[]> {
  const records = await prisma.complaint.findMany({
    where: {
      ...warehouseWhere(filters),
      ...(dateRange(filters) ? { createdAt: dateRange(filters) } : {}),
    },
    orderBy: { createdAt: "desc" },
    include: {
      warehouse: { select: { code: true, name: true } },
      raisedBy: { select: { name: true } },
      resolvedBy: { select: { name: true } },
      messages: {
        orderBy: { createdAt: "asc" },
        include: { user: { select: { name: true } } },
      },
    },
  });
  const files = await attachmentCounts("COMPLAINT", records.map((record) => record.id));

  return [
    sheet(
      "Complaints",
      [
        { key: "createdAt", label: "Created at" },
        { key: "warehouseCode", label: "Code" },
        { key: "warehouseName", label: "Warehouse" },
        { key: "raisedBy", label: "Raised by" },
        { key: "targetType", label: "Target" },
        { key: "targetId", label: "Target ID" },
        { key: "description", label: "Description" },
        { key: "correctValues", label: "Correct values" },
        { key: "status", label: "Status" },
        { key: "resolutionNote", label: "Resolution note" },
        { key: "rejectReason", label: "Reject reason" },
        { key: "resolvedBy", label: "Resolved by" },
        { key: "resolvedAt", label: "Resolved at" },
        { key: "messages", label: "Messages" },
        { key: "attachmentCount", label: "Attachments" },
        { key: "attachmentNames", label: "Attachment names" },
      ],
      records.map((record) => {
        const attachment = files.get(record.id);
        return {
          createdAt: formatKarachiDateTime(record.createdAt),
          warehouseCode: record.warehouse.code,
          warehouseName: record.warehouse.name,
          raisedBy: record.raisedBy.name,
          targetType: record.targetType.replaceAll("_", " "),
          targetId: record.targetId,
          description: record.description,
          correctValues: jsonText(record.correctValues),
          status: record.status,
          resolutionNote: record.resolutionNote ?? "",
          rejectReason: record.rejectReason ?? "",
          resolvedBy: record.resolvedBy?.name ?? "",
          resolvedAt: record.resolvedAt ? formatKarachiDateTime(record.resolvedAt) : "",
          messages: record.messages
            .map((message) => `${formatKarachiDateTime(message.createdAt)} ${message.user.name}: ${message.message}`)
            .join(" | "),
          attachmentCount: String(attachment?.count ?? 0),
          attachmentNames: attachment?.names ?? "",
        };
      }),
    ),
  ];
}

async function buildWarehouses(filters: ReportFilters): Promise<ReportSheet[]> {
  const warehouses = await loadWarehouses(filters);

  return [
    sheet(
      "Warehouses",
      [
        { key: "code", label: "Code" },
        { key: "name", label: "Warehouse" },
        { key: "province", label: "Province" },
        { key: "district", label: "District" },
        { key: "setup", label: "Setup" },
        { key: "setupAt", label: "Setup at" },
        { key: "active", label: "Active" },
        { key: "admin", label: "Admin" },
        { key: "adminEmail", label: "Admin email" },
        { key: "createdAt", label: "Created at" },
      ],
      warehouses.map((warehouse) => ({
        code: warehouse.code,
        name: passcoZoneName(warehouse),
        province: warehouse.province,
        district: warehouse.district,
        setup: warehouse.setupCompletedAt ? "Done" : "Pending",
        setupAt: warehouse.setupCompletedAt ? formatKarachiDateTime(warehouse.setupCompletedAt) : "",
        active: warehouse.isActive ? "Yes" : "No",
        admin: warehouse.users[0]?.name ?? "",
        adminEmail: warehouse.users[0]?.email ?? "",
        createdAt: formatKarachiDateTime(warehouse.createdAt),
      })),
    ),
  ];
}

async function buildUsers(filters: ReportFilters): Promise<ReportSheet[]> {
  const admins = await prisma.user.findMany({
    where: {
      role: "ADMIN",
      ...(filters.warehouseId ? { warehouseId: filters.warehouseId } : {}),
    },
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    include: { warehouse: { select: { code: true, name: true } } },
  });

  return [
    sheet(
      "Users",
      [
        { key: "name", label: "Name" },
        { key: "fatherName", label: "Father name" },
        { key: "email", label: "Email" },
        { key: "cnic", label: "CNIC" },
        { key: "phone", label: "Phone" },
        { key: "designation", label: "Designation" },
        { key: "warehouseCode", label: "Code" },
        { key: "warehouseName", label: "Warehouse" },
        { key: "active", label: "Active" },
        { key: "lastLogin", label: "Last login" },
        { key: "deactivatedAt", label: "Deactivated at" },
        { key: "createdAt", label: "Created at" },
      ],
      admins.map((admin) => ({
        name: admin.name,
        fatherName: admin.fatherName ?? "",
        email: admin.email,
        cnic: admin.cnic ?? "",
        phone: admin.phone ?? "",
        designation: admin.designation ?? "",
        warehouseCode: admin.warehouse?.code ?? "",
        warehouseName: admin.warehouse?.name ?? "",
        active: admin.isActive ? "Yes" : "No",
        lastLogin: admin.lastLoginAt ? formatKarachiDateTime(admin.lastLoginAt) : "",
        deactivatedAt: admin.deactivatedAt ? formatKarachiDateTime(admin.deactivatedAt) : "",
        createdAt: formatKarachiDateTime(admin.createdAt),
      })),
    ),
  ];
}

async function buildAudit(filters: ReportFilters): Promise<ReportSheet[]> {
  const logs = await prisma.auditLog.findMany({
    where: dateRange(filters) ? { createdAt: dateRange(filters) } : undefined,
    orderBy: { createdAt: "desc" },
    include: { user: { select: { name: true, email: true, role: true } } },
  });

  return [
    sheet(
      "Audit log",
      [
        { key: "time", label: "Time" },
        { key: "user", label: "User" },
        { key: "email", label: "Email" },
        { key: "role", label: "Role" },
        { key: "action", label: "Action" },
        { key: "entityType", label: "Entity" },
        { key: "entityId", label: "Entity ID" },
        { key: "reason", label: "Reason" },
        { key: "oldValues", label: "Old values" },
        { key: "newValues", label: "New values" },
      ],
      logs.map((log) => ({
        time: formatKarachiDateTime(log.createdAt),
        user: log.user.name,
        email: log.user.email,
        role: log.user.role,
        action: log.action.replaceAll("_", " "),
        entityType: log.entityType,
        entityId: log.entityId,
        reason: log.reason ?? "",
        oldValues: jsonText(log.oldValues),
        newValues: jsonText(log.newValues),
      })),
    ),
  ];
}

async function sheetsForType(
  user: SessionUser,
  filters: ReportFilters,
  type: ReportType,
): Promise<ReportSheet[]> {
  switch (type) {
    case "current-stock":
      return buildCurrentStock(filters);
    case "passco":
      return buildPassco(filters);
    case "match":
      return buildMatch(filters);
    case "ledger":
      return buildLedger(filters);
    case "stock-in":
      return buildStockIn(filters);
    case "stock-out":
      return buildStockOut(filters);
    case "recovery":
      return buildRecovery(filters);
    case "complaints":
      return buildComplaints(filters);
    case "warehouses":
      return buildWarehouses(filters);
    case "users":
      if (user.role !== "SUPER_ADMIN") throw new Error("Users report is only for Super Admin.");
      return buildUsers(filters);
    case "audit":
      if (user.role !== "SUPER_ADMIN") throw new Error("Audit report is only for Super Admin.");
      return buildAudit(filters);
    case "full": {
      const types = availableReports(user)
        .map((option) => option.type)
        .filter((item) => item !== "full");
      const groups = await Promise.all(types.map((item) => sheetsForType(user, filters, item)));
      return groups.flat();
    }
  }
}

export async function buildReport(user: SessionUser, filters: ReportFilters): Promise<BuiltReport> {
  const option = REPORT_OPTIONS.find((item) => item.type === filters.type) ?? REPORT_OPTIONS[0];
  const warehouse = filters.warehouseId
    ? await prisma.warehouse.findUnique({
        where: { id: filters.warehouseId },
        select: { code: true, name: true, district: true },
      })
    : null;

  return {
    type: filters.type,
    title: option.label,
    description: option.description,
    scopeLabel: warehouse
      ? `${warehouse.code} · ${passcoZoneName(warehouse)}`
      : user.role === "SUPER_ADMIN"
        ? "All warehouses"
        : "Assigned warehouse",
    generatedAt: formatKarachiDateTime(new Date()),
    sheets: await sheetsForType(user, filters, filters.type),
  };
}

function csvEscape(value: string) {
  if (/[",\n]/.test(value)) return `"${value.replaceAll('"', '""')}"`;
  return value;
}

export function reportToCsv(report: BuiltReport) {
  const parts = report.sheets.map((item) => {
    const header = item.columns.map((column) => csvEscape(column.label)).join(",");
    const rows = item.rows.map((row) =>
      item.columns.map((column) => csvEscape(row[column.key] ?? "")).join(","),
    );
    return [`# ${item.name}`, header, ...rows].join("\n");
  });

  return `\uFEFF${parts.join("\n\n")}`;
}

function xmlEscape(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function sheetXml(item: ReportSheet) {
  const header = `<Row>${item.columns
    .map((column) => `<Cell><Data ss:Type="String">${xmlEscape(column.label)}</Data></Cell>`)
    .join("")}</Row>`;
  const rows = item.rows
    .map(
      (row) =>
        `<Row>${item.columns
          .map((column) => `<Cell><Data ss:Type="String">${xmlEscape(row[column.key] ?? "")}</Data></Cell>`)
          .join("")}</Row>`,
    )
    .join("");

  return `<Worksheet ss:Name="${xmlEscape(item.name.slice(0, 31))}"><Table>${header}${rows}</Table></Worksheet>`;
}

export function reportToExcel(report: BuiltReport) {
  return `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
${report.sheets.map(sheetXml).join("\n")}
</Workbook>`;
}

export function reportFileName(report: BuiltReport, format: "csv" | "xls") {
  const stamp = new Date().toISOString().slice(0, 10);
  return `mnfsr-${report.type}-${stamp}.${format}`;
}
