import "server-only";
import { Prisma } from "../generated/prisma/client";
import type {
  LedgerSourceType,
  StockCondition,
  WheatType,
} from "../generated/prisma/client";
import { lineKg, mtToKg, normalizeBagWeight, toDecimal } from "@/lib/decimal";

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
