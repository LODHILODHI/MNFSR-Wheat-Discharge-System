import "server-only";
import { prisma } from "@/lib/prisma";
import {
  emptyPasscoFigures,
  sumPasscoFigures,
  type PasscoCalculatedFigures,
} from "@/lib/passco-calc";
import { decimalString } from "@/lib/decimal";
import type { Prisma } from "@/generated/prisma/client";

type Tx = Prisma.TransactionClient;

function figuresFromRow(row: Record<keyof PasscoCalculatedFigures, Prisma.Decimal | string>): PasscoCalculatedFigures {
  return {
    openingLocal: decimalString(row.openingLocal),
    openingImported: decimalString(row.openingImported),
    openingTotal: decimalString(row.openingTotal),
    shortageTheftLocal: decimalString(row.shortageTheftLocal),
    shortageTheftImported: decimalString(row.shortageTheftImported),
    shortageTheftTotal: decimalString(row.shortageTheftTotal),
    damagedPcsirUnfitLocal: decimalString(row.damagedPcsirUnfitLocal),
    damagedPcsirUnfitImported: decimalString(row.damagedPcsirUnfitImported),
    damagedPcsirUnfitTotal: decimalString(row.damagedPcsirUnfitTotal),
    damagedFloodLocal: decimalString(row.damagedFloodLocal),
    damagedFloodImported: decimalString(row.damagedFloodImported),
    damagedFloodTotal: decimalString(row.damagedFloodTotal),
    deterioratedLocal: decimalString(row.deterioratedLocal),
    deterioratedImported: decimalString(row.deterioratedImported),
    deterioratedTotal: decimalString(row.deterioratedTotal),
    totalLossesLocal: decimalString(row.totalLossesLocal),
    totalLossesImported: decimalString(row.totalLossesImported),
    totalLossesTotal: decimalString(row.totalLossesTotal),
    dispatchLocal: decimalString(row.dispatchLocal),
    dispatchImported: decimalString(row.dispatchImported),
    dispatchTotal: decimalString(row.dispatchTotal),
    closingLocal: decimalString(row.closingLocal),
    closingImported: decimalString(row.closingImported),
    closingTotal: decimalString(row.closingTotal),
  };
}

export async function recalculatePasscoReportTotals(tx: Tx, reportId: string) {
  const zones = await tx.passcoZonePosition.findMany({
    where: { reportId },
  });
  const totals = zones.length
    ? sumPasscoFigures(zones.map((zone) => figuresFromRow(zone)))
    : emptyPasscoFigures();

  await tx.passcoStockReport.update({
    where: { id: reportId },
    data: totals,
  });
}

export async function nextPasscoSrNo(tx: Tx, reportId: string) {
  const last = await tx.passcoZonePosition.findFirst({
    where: { reportId },
    orderBy: { srNo: "desc" },
    select: { srNo: true },
  });
  return (last?.srNo ?? 0) + 1;
}

export { prisma };
