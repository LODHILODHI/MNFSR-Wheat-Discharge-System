import { Prisma } from "../generated/prisma/client";
import {
  PASSCO_INPUT_FIELDS,
  calculatePasscoFigures,
  emptyPasscoInput,
  type PasscoInputFigures,
} from "@/lib/passco-calc";
import { decimalString, kgToMt, toDecimal } from "@/lib/decimal";

export const LATEST_STOCK_SOURCE_TYPES = ["DISPATCH", "RECOVERY", "STOCK_IN"] as const;

export type LatestStockSourceType = (typeof LATEST_STOCK_SOURCE_TYPES)[number];

export type LatestStockLedgerRow = {
  warehouseId: string;
  createdAt: Date;
  sourceType: string;
  wheatType: "LOCAL" | "IMPORTED";
  condition: "GOOD" | "DAMAGED";
  kgDelta: Prisma.Decimal | string | number;
};

type FigureValue = Prisma.Decimal | string | number;

export type LatestStockFigures = {
  openingLocal: FigureValue;
  openingImported: FigureValue;
  openingTotal: FigureValue;
  shortageTheftLocal: FigureValue;
  shortageTheftImported: FigureValue;
  shortageTheftTotal: FigureValue;
  damagedPcsirUnfitLocal: FigureValue;
  damagedPcsirUnfitImported: FigureValue;
  damagedPcsirUnfitTotal: FigureValue;
  damagedFloodLocal: FigureValue;
  damagedFloodImported: FigureValue;
  damagedFloodTotal: FigureValue;
  deterioratedLocal: FigureValue;
  deterioratedImported: FigureValue;
  deterioratedTotal: FigureValue;
  totalLossesLocal: FigureValue;
  totalLossesImported: FigureValue;
  totalLossesTotal: FigureValue;
  dispatchLocal: FigureValue;
  dispatchImported: FigureValue;
  dispatchTotal: FigureValue;
};

type MovementTotals = {
  openingLocalKg: Prisma.Decimal;
  openingImportedKg: Prisma.Decimal;
  dispatchLocalKg: Prisma.Decimal;
  dispatchImportedKg: Prisma.Decimal;
};

function emptyMovementTotals(): MovementTotals {
  return {
    openingLocalKg: toDecimal(0),
    openingImportedKg: toDecimal(0),
    dispatchLocalKg: toDecimal(0),
    dispatchImportedKg: toDecimal(0),
  };
}

function addKg(current: Prisma.Decimal, kg: Prisma.Decimal) {
  return current.add(kg).toDecimalPlaces(3);
}

export function movementTotalsFromLedger(rows: LatestStockLedgerRow[]): MovementTotals {
  const totals = emptyMovementTotals();

  for (const row of rows) {
    if (row.condition !== "GOOD") {
      continue;
    }

    const kg = toDecimal(row.kgDelta).toDecimalPlaces(3);
    if (row.sourceType === "DISPATCH") {
      if (row.wheatType === "LOCAL") {
        totals.dispatchLocalKg = addKg(totals.dispatchLocalKg, kg.neg());
      } else {
        totals.dispatchImportedKg = addKg(totals.dispatchImportedKg, kg.neg());
      }
      continue;
    }

    if (row.sourceType === "RECOVERY" || row.sourceType === "STOCK_IN") {
      if (row.wheatType === "LOCAL") {
        totals.openingLocalKg = addKg(totals.openingLocalKg, kg);
      } else {
        totals.openingImportedKg = addKg(totals.openingImportedKg, kg);
      }
    }
  }

  return totals;
}

export function ledgerAfterBaseline(
  rows: LatestStockLedgerRow[],
  warehouseId: string,
  baselineAt: Date,
) {
  return rows.filter(
    (row) => row.warehouseId === warehouseId && row.createdAt.getTime() > baselineAt.getTime(),
  );
}

function inputFromZone(zone: LatestStockFigures): PasscoInputFigures {
  const input = emptyPasscoInput();
  for (const field of PASSCO_INPUT_FIELDS) {
    input[field] = decimalString(zone[field].toString());
  }
  return input;
}

function addMt(base: Prisma.Decimal | string | number, extraKg: Prisma.Decimal) {
  return toDecimal(base).add(kgToMt(extraKg)).toDecimalPlaces(3);
}

export function applyLatestStockMovements<T extends LatestStockFigures>(
  zone: T,
  rows: LatestStockLedgerRow[],
): T {
  const movements = movementTotalsFromLedger(rows);
  const input = inputFromZone(zone);
  input.openingLocal = decimalString(addMt(zone.openingLocal, movements.openingLocalKg));
  input.openingImported = decimalString(addMt(zone.openingImported, movements.openingImportedKg));
  input.dispatchLocal = decimalString(addMt(zone.dispatchLocal, movements.dispatchLocalKg));
  input.dispatchImported = decimalString(addMt(zone.dispatchImported, movements.dispatchImportedKg));

  const figures = calculatePasscoFigures(input);

  return {
    ...zone,
    openingLocal: toDecimal(figures.openingLocal),
    openingImported: toDecimal(figures.openingImported),
    openingTotal: toDecimal(figures.openingTotal),
    shortageTheftLocal: toDecimal(figures.shortageTheftLocal),
    shortageTheftImported: toDecimal(figures.shortageTheftImported),
    shortageTheftTotal: toDecimal(figures.shortageTheftTotal),
    damagedPcsirUnfitLocal: toDecimal(figures.damagedPcsirUnfitLocal),
    damagedPcsirUnfitImported: toDecimal(figures.damagedPcsirUnfitImported),
    damagedPcsirUnfitTotal: toDecimal(figures.damagedPcsirUnfitTotal),
    damagedFloodLocal: toDecimal(figures.damagedFloodLocal),
    damagedFloodImported: toDecimal(figures.damagedFloodImported),
    damagedFloodTotal: toDecimal(figures.damagedFloodTotal),
    deterioratedLocal: toDecimal(figures.deterioratedLocal),
    deterioratedImported: toDecimal(figures.deterioratedImported),
    deterioratedTotal: toDecimal(figures.deterioratedTotal),
    totalLossesLocal: toDecimal(figures.totalLossesLocal),
    totalLossesImported: toDecimal(figures.totalLossesImported),
    totalLossesTotal: toDecimal(figures.totalLossesTotal),
    dispatchLocal: toDecimal(figures.dispatchLocal),
    dispatchImported: toDecimal(figures.dispatchImported),
    dispatchTotal: toDecimal(figures.dispatchTotal),
  };
}
