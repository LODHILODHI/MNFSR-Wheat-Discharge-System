import "server-only";
import { Prisma } from "../generated/prisma/client";
import type {
  LedgerSourceType,
  StockCondition,
  WheatType,
} from "../generated/prisma/client";
import { kgToMt, lineKg, mtToKg, normalizeBagWeight, toDecimal } from "@/lib/decimal";

export const INTERNAL_BAG_KG = new Prisma.Decimal(1);

export function isWholeKg(value: Prisma.Decimal | string | number) {
  const quantity = toDecimal(value).toDecimalPlaces(3);
  return quantity.equals(quantity.toDecimalPlaces(0));
}

export function quantityToInternalLine(quantityKg: Prisma.Decimal | string | number) {
  const quantity = toDecimal(quantityKg).toDecimalPlaces(3);
  return {
    bagWeightKg: INTERNAL_BAG_KG,
    numberOfBags: Number(quantity.toFixed(0)),
    totalKg: quantity,
  };
}

export function quantityToStoredLine(input: {
  kg: Prisma.Decimal | string | number;
  unit: "KG" | "MT" | "BAGS";
  bagWeightKg?: string | null;
  bags?: number | null;
}) {
  if (input.unit === "BAGS" && input.bagWeightKg && input.bags && input.bags > 0) {
    return {
      bagWeightKg: normalizeBagWeight(input.bagWeightKg),
      numberOfBags: input.bags,
      totalKg: toDecimal(input.kg).toDecimalPlaces(3),
    };
  }

  return quantityToInternalLine(input.kg);
}

export type StockDelta = {
  wheatType: WheatType;
  bagWeightKg: Prisma.Decimal;
  condition: StockCondition;
  bagsDelta: number;
  kgDelta: Prisma.Decimal;
};

type Tx = Prisma.TransactionClient;

function balanceKey(delta: Pick<StockDelta, "wheatType" | "bagWeightKg" | "condition">) {
  return `${delta.wheatType}|${normalizeBagWeight(delta.bagWeightKg).toFixed(3)}|${delta.condition}`;
}

export function mergeStockDeltas(deltas: StockDelta[]) {
  const merged = new Map<string, StockDelta>();

  for (const delta of deltas) {
    const key = balanceKey(delta);
    const current = merged.get(key);
    if (!current) {
      merged.set(key, {
        ...delta,
        bagWeightKg: normalizeBagWeight(delta.bagWeightKg),
        kgDelta: toDecimal(delta.kgDelta).toDecimalPlaces(3),
      });
      continue;
    }

    current.bagsDelta += delta.bagsDelta;
    current.kgDelta = current.kgDelta.add(delta.kgDelta).toDecimalPlaces(3);
  }

  return [...merged.values()].filter(
    (delta) => delta.bagsDelta !== 0 || !delta.kgDelta.isZero(),
  );
}

export function openingLinesToDeltas(
  lines: Array<{
    wheatType: WheatType;
    bagWeightKg: string;
    numberOfBags: number;
    condition: StockCondition;
  }>,
): StockDelta[] {
  return mergeStockDeltas(
    lines.map((line) => ({
      wheatType: line.wheatType,
      bagWeightKg: normalizeBagWeight(line.bagWeightKg),
      condition: line.condition,
      bagsDelta: line.numberOfBags,
      kgDelta: lineKg(line.bagWeightKg, line.numberOfBags),
    })),
  );
}

export function dispatchLinesToDeltas(
  wheatType: WheatType,
  lines: Array<{ bagWeightKg: string; numberOfBags: number }>,
): StockDelta[] {
  return mergeStockDeltas(
    lines.map((line) => ({
      wheatType,
      bagWeightKg: normalizeBagWeight(line.bagWeightKg),
      condition: "GOOD" as const,
      bagsDelta: -line.numberOfBags,
      kgDelta: lineKg(line.bagWeightKg, line.numberOfBags).neg(),
    })),
  );
}

export function recoveryLinesToDeltas(
  wheatType: WheatType,
  lines: Array<{
    bagWeightKg: string;
    numberOfBags: number;
    condition: StockCondition;
  }>,
): StockDelta[] {
  return mergeStockDeltas(
    lines.map((line) => ({
      wheatType,
      bagWeightKg: normalizeBagWeight(line.bagWeightKg),
      condition: line.condition,
      bagsDelta: line.numberOfBags,
      kgDelta: lineKg(line.bagWeightKg, line.numberOfBags),
    })),
  );
}

export function stockInLinesToDeltas(
  wheatType: WheatType,
  lines: Array<{ bagWeightKg: string; numberOfBags: number }>,
): StockDelta[] {
  return mergeStockDeltas(
    lines.map((line) => ({
      wheatType,
      bagWeightKg: normalizeBagWeight(line.bagWeightKg),
      condition: "GOOD" as const,
      bagsDelta: line.numberOfBags,
      kgDelta: lineKg(line.bagWeightKg, line.numberOfBags),
    })),
  );
}

export function sumDeltaKg(deltas: StockDelta[]) {
  return deltas.reduce(
    (total, delta) => total.add(delta.kgDelta),
    new Prisma.Decimal(0),
  );
}

export function sumDeltaBags(deltas: StockDelta[]) {
  return deltas.reduce((total, delta) => total + delta.bagsDelta, 0);
}

export async function lockWarehouse(tx: Tx, warehouseId: string) {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM warehouses WHERE id = ${warehouseId} FOR UPDATE
  `;

  if (rows.length === 0) {
    throw new Error("Warehouse not found.");
  }

  await tx.$queryRaw`
    SELECT id FROM stock_balances WHERE warehouse_id = ${warehouseId} FOR UPDATE
  `;

  const warehouse = await tx.warehouse.findUnique({
    where: { id: warehouseId },
  });

  if (!warehouse) {
    throw new Error("Warehouse not found.");
  }

  return warehouse;
}

export async function getWarehouseStockKg(tx: Tx, warehouseId: string) {
  const balances = await tx.stockBalance.findMany({
    where: { warehouseId },
    select: { quantityKg: true },
  });

  return balances.reduce(
    (total, balance) => total.add(balance.quantityKg),
    new Prisma.Decimal(0),
  );
}

export async function assertCapacity(
  tx: Tx,
  warehouseId: string,
  capacityMt: Prisma.Decimal,
  incomingKg: Prisma.Decimal,
) {
  const currentKg = await getWarehouseStockKg(tx, warehouseId);
  const capacityKg = mtToKg(capacityMt);
  const nextKg = currentKg.add(incomingKg);

  if (nextKg.gt(capacityKg)) {
    throw new Error(
      `This quantity exceeds warehouse capacity. Capacity is ${capacityMt.toFixed(3)} MT (${capacityKg.toFixed(3)} kg). Current stock is ${currentKg.toFixed(3)} kg.`,
    );
  }

  return { currentKg, nextKg, capacityKg };
}

export async function checkCapacity(
  tx: Tx,
  warehouseId: string,
  capacityMt: Prisma.Decimal,
  incomingKg: Prisma.Decimal,
) {
  const currentKg = await getWarehouseStockKg(tx, warehouseId);
  const capacityKg = mtToKg(capacityMt);
  const nextKg = currentKg.add(incomingKg);

  return {
    currentKg,
    nextKg,
    capacityKg,
    overCapacity: nextKg.gt(capacityKg),
  };
}

export async function deltasForQuantityOut(
  tx: Tx,
  input: {
    warehouseId: string;
    wheatType: WheatType;
    quantityKg: Prisma.Decimal;
  },
) {
  if (!isWholeKg(input.quantityKg) || input.quantityKg.lte(0)) {
    throw new Error("Enter quantity in whole kilograms.");
  }

  const balances = await tx.stockBalance.findMany({
    where: {
      warehouseId: input.warehouseId,
      wheatType: input.wheatType,
      condition: "GOOD",
      quantityKg: { gt: 0 },
    },
    orderBy: { bagWeightKg: "asc" },
  });

  const availableKg = balances.reduce(
    (total, balance) => total.add(balance.quantityKg),
    new Prisma.Decimal(0),
  );

  if (availableKg.lt(input.quantityKg)) {
    throw new Error(
      `Not enough GOOD ${input.wheatType === "LOCAL" ? "Local" : "Imported"} stock. Available is ${kgToMt(availableKg).toFixed(3)} MT.`,
    );
  }

  let remaining = input.quantityKg.toDecimalPlaces(3);
  const deltas: StockDelta[] = [];

  for (const balance of balances) {
    if (remaining.lte(0)) {
      break;
    }

    const take = Prisma.Decimal.min(toDecimal(balance.quantityKg), remaining).toDecimalPlaces(3);
    const bagsExact = take.div(balance.bagWeightKg);
    if (!bagsExact.equals(bagsExact.toDecimalPlaces(0))) {
      throw new Error("This quantity cannot be released from the current stock.");
    }

    deltas.push({
      wheatType: input.wheatType,
      bagWeightKg: toDecimal(balance.bagWeightKg),
      condition: "GOOD",
      bagsDelta: -Number(bagsExact.toFixed(0)),
      kgDelta: take.neg(),
    });
    remaining = remaining.sub(take).toDecimalPlaces(3);
  }

  return deltas;
}

export async function deltasToSetGoodStockKg(
  tx: Tx,
  input: {
    warehouseId: string;
    wheatType: WheatType;
    targetKg: Prisma.Decimal;
  },
) {
  if (!isWholeKg(input.targetKg) || input.targetKg.lt(0)) {
    throw new Error("Enter stock in whole kilograms.");
  }

  const balances = await tx.stockBalance.findMany({
    where: {
      warehouseId: input.warehouseId,
      wheatType: input.wheatType,
      condition: "GOOD",
    },
    select: { quantityKg: true },
  });
  const currentKg = balances
    .reduce((total, balance) => total.add(balance.quantityKg), new Prisma.Decimal(0))
    .toDecimalPlaces(3);
  const targetKg = input.targetKg.toDecimalPlaces(3);

  if (currentKg.equals(targetKg)) {
    return [];
  }

  if (targetKg.gt(currentKg)) {
    return deltasForQuantityIn(input.wheatType, targetKg.sub(currentKg), "GOOD");
  }

  return deltasForQuantityOut(tx, {
    warehouseId: input.warehouseId,
    wheatType: input.wheatType,
    quantityKg: currentKg.sub(targetKg),
  });
}

export function deltasForQuantityIn(
  wheatType: WheatType,
  quantityKg: Prisma.Decimal,
  condition: StockCondition,
) {
  if (quantityKg.lte(0)) {
    return [];
  }
  if (!isWholeKg(quantityKg)) {
    throw new Error("Enter quantity in whole kilograms.");
  }

  return [
    {
      wheatType,
      bagWeightKg: INTERNAL_BAG_KG,
      condition,
      bagsDelta: Number(quantityKg.toFixed(0)),
      kgDelta: quantityKg.toDecimalPlaces(3),
    },
  ];
}

export async function reverseSourceStock(
  tx: Tx,
  input: {
    warehouseId: string;
    userId: string;
    sourceType: LedgerSourceType;
    sourceId: string;
  },
) {
  const rows = await tx.stockLedger.findMany({
    where: {
      warehouseId: input.warehouseId,
      sourceType: input.sourceType,
      sourceId: input.sourceId,
    },
  });

  const deltas = mergeStockDeltas(
    rows.map((row) => ({
      wheatType: row.wheatType,
      bagWeightKg: toDecimal(row.bagWeightKg),
      condition: row.condition,
      bagsDelta: -row.bagsDelta,
      kgDelta: toDecimal(row.kgDelta).neg(),
    })),
  );

  if (deltas.length === 0) {
    return;
  }

  await applyStockChanges(tx, {
    ...input,
    deltas,
  });
}

export async function applyStockChanges(
  tx: Tx,
  input: {
    warehouseId: string;
    userId: string;
    sourceType: LedgerSourceType;
    sourceId: string;
    deltas: StockDelta[];
  },
) {
  const deltas = mergeStockDeltas(input.deltas);

  for (const delta of deltas) {
    const bagWeightKg = normalizeBagWeight(delta.bagWeightKg);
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
    const nextKg = toDecimal(existing?.quantityKg ?? 0)
      .add(delta.kgDelta)
      .toDecimalPlaces(3);

    if (nextBags < 0 || nextKg.lt(0)) {
      throw new Error("Stock cannot go negative.");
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
        kgDelta: delta.kgDelta,
        sourceType: input.sourceType,
        sourceId: input.sourceId,
        userId: input.userId,
      },
    });
  }
}

export async function runStockTransaction<T>(
  fn: (tx: Tx) => Promise<T>,
) {
  const { prisma } = await import("@/lib/prisma");
  return prisma.$transaction(fn, {
    isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
    timeout: 15000,
  });
}
