"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireSuperAdmin } from "@/lib/dal";
import { decimalString, kgToMt, mtToKg } from "@/lib/decimal";
import {
  PASSCO_INPUT_FIELDS,
  calculatePasscoFigures,
  emptyPasscoInput,
  normalizePasscoMt,
  parsePasscoInputs,
  roundPasscoMt,
  type PasscoCalculatedFigures,
} from "@/lib/passco-calc";
import { recalculatePasscoReportTotals } from "@/lib/passco-store";
import {
  LATEST_STOCK_SOURCE_TYPES,
  applyLatestStockMovements,
} from "@/lib/latest-stock";
import { saveErrorMessage } from "@/lib/save-error";
import {
  applyStockChanges,
  deltasToSetGoodStockKg,
  isWholeKg,
  lockWarehouse,
  runStockTransaction,
} from "@/lib/stock";
import type { PasscoFormState } from "@/lib/validations/passco";

const WAREHOUSE_STOCK_ENTITY = "warehouse_stock";

type WarehouseStockSnapshot = {
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  localMt: string;
  importedMt: string;
  closingLocal: string;
  closingImported: string;
  closingTotal: string;
} & Partial<PasscoCalculatedFigures>;

function fieldErrors(errors: Record<string, string | undefined>) {
  return Object.fromEntries(
    Object.entries(errors)
      .filter((entry): entry is [string, string] => Boolean(entry[1]))
      .map(([key, value]) => [key, [value]]),
  );
}

function snapshotFromZone(
  warehouse: { id: string; code: string; name: string },
  localMt: string,
  importedMt: string,
  figures?: PasscoCalculatedFigures,
): WarehouseStockSnapshot {
  return {
    warehouseId: warehouse.id,
    warehouseCode: warehouse.code,
    warehouseName: warehouse.name,
    ...figures,
    localMt,
    importedMt,
    closingLocal: localMt,
    closingImported: importedMt,
    closingTotal: decimalString(kgToMt(mtToKg(localMt).add(mtToKg(importedMt)))),
  };
}

function figuresFromZone(zone: Record<string, unknown>): PasscoCalculatedFigures {
  const input = emptyPasscoInput();
  for (const field of PASSCO_INPUT_FIELDS) {
    const value = zone[field];
    input[field] = decimalString(
      typeof value === "string" || typeof value === "number"
        ? value
        : value && typeof value === "object" && "toString" in value
          ? value.toString()
          : "0",
    );
  }
  return calculatePasscoFigures(input);
}

function snapshotsEqual(left: WarehouseStockSnapshot, right: WarehouseStockSnapshot) {
  return JSON.stringify(left) === JSON.stringify(right);
}

export async function updateWarehouseStockAction(
  warehouseId: string,
  _prev: PasscoFormState,
  formData: FormData,
): Promise<PasscoFormState> {
  const user = await requireSuperAdmin();
  const warehouse = await prisma.warehouse.findUnique({
    where: { id: warehouseId },
    select: {
      id: true,
      code: true,
      name: true,
      isActive: true,
      setupCompletedAt: true,
    },
  });

  if (!warehouse) {
    return { message: "Warehouse not found." };
  }
  if (!warehouse.isActive) {
    return { message: "This warehouse is inactive." };
  }
  if (!warehouse.setupCompletedAt) {
    return { message: "Complete warehouse setup before editing stock figures." };
  }

  const localMt = roundPasscoMt(String(formData.get("localMt") ?? ""));
  const importedMt = roundPasscoMt(String(formData.get("importedMt") ?? ""));
  const stockErrors: Record<string, string> = {};
  if (localMt == null) {
    stockErrors.localMt = "Enter a zero or positive Local MT value with up to 3 decimals.";
  }
  if (importedMt == null) {
    stockErrors.importedMt = "Enter a zero or positive Imported MT value with up to 3 decimals.";
  }
  if (localMt && !isWholeKg(mtToKg(localMt))) {
    stockErrors.localMt = "Local stock must convert to whole kilograms.";
  }
  if (importedMt && !isWholeKg(mtToKg(importedMt))) {
    stockErrors.importedMt = "Imported stock must convert to whole kilograms.";
  }

  const parsedInputs = parsePasscoInputs(
    Object.fromEntries(
      PASSCO_INPUT_FIELDS.map((field) => {
        const raw = String(formData.get(field) ?? "");
        const rounded = roundPasscoMt(raw, field.startsWith("shortageTheft"));
        return [field, rounded ?? raw];
      }),
    ),
  );

  if (Object.keys(stockErrors).length > 0 || !parsedInputs.figures || !localMt || !importedMt) {
    return {
      errors: {
        ...fieldErrors(stockErrors),
        ...fieldErrors(parsedInputs.errors),
      },
    };
  }

  const figures = calculatePasscoFigures(parsedInputs.figures);
  const nextSnapshotBase = snapshotFromZone(warehouse, localMt, importedMt, figures);

  try {
    const result = await runStockTransaction(async (tx) => {
      const locked = await lockWarehouse(tx, warehouse.id);
      if (!locked.isActive) {
        throw new Error("This warehouse is inactive.");
      }

      const zone = await tx.passcoZonePosition.findFirst({
        where: { warehouseId: warehouse.id },
        orderBy: { report: { stockDate: "asc" } },
      });
      if (!zone) {
        throw new Error("This warehouse has no stored stock figures to edit.");
      }

      const balances = await tx.stockBalance.findMany({
        where: { warehouseId: warehouse.id, condition: "GOOD" },
        select: { wheatType: true, quantityKg: true },
      });
      const currentLocalKg = balances
        .filter((balance) => balance.wheatType === "LOCAL")
        .reduce((total, balance) => total.add(balance.quantityKg), mtToKg(0));
      const currentImportedKg = balances
        .filter((balance) => balance.wheatType === "IMPORTED")
        .reduce((total, balance) => total.add(balance.quantityKg), mtToKg(0));

      const laterMovements = await tx.stockLedger.findMany({
        where: {
          warehouseId: warehouse.id,
          sourceType: { in: [...LATEST_STOCK_SOURCE_TYPES] },
          createdAt: { gt: zone.updatedAt },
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
      const latestZone = applyLatestStockMovements(zone, laterMovements);

      const oldSnapshot = snapshotFromZone(
        warehouse,
        decimalString(kgToMt(currentLocalKg)),
        decimalString(kgToMt(currentImportedKg)),
        figuresFromZone(latestZone),
      );
      const nextSnapshot = {
        ...nextSnapshotBase,
        warehouseName: zone.zone,
      };
      oldSnapshot.warehouseName = zone.zone;

      if (snapshotsEqual(oldSnapshot, nextSnapshot)) {
        return { changed: false as const, reportId: zone.reportId };
      }

      const localDeltas = await deltasToSetGoodStockKg(tx, {
        warehouseId: warehouse.id,
        wheatType: "LOCAL",
        targetKg: mtToKg(localMt),
      });
      const importedDeltas = await deltasToSetGoodStockKg(tx, {
        warehouseId: warehouse.id,
        wheatType: "IMPORTED",
        targetKg: mtToKg(importedMt),
      });

      await applyStockChanges(tx, {
        warehouseId: warehouse.id,
        userId: user.id,
        sourceType: "EDIT",
        sourceId: warehouse.id,
        deltas: [...localDeltas, ...importedDeltas],
      });

      await tx.passcoZonePosition.update({
        where: { id: zone.id },
        data: {
          ...figures,
          closingLocal: localMt,
          closingImported: importedMt,
          closingTotal: nextSnapshot.closingTotal,
        },
      });
      await recalculatePasscoReportTotals(tx, zone.reportId);

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "UPDATE",
          entityType: WAREHOUSE_STOCK_ENTITY,
          entityId: warehouse.id,
          oldValues: oldSnapshot,
          newValues: nextSnapshot,
        },
      });

      return { changed: true as const, reportId: zone.reportId };
    });

    revalidatePath(`/warehouses/${warehouse.id}`);
    revalidatePath(`/warehouses/${warehouse.id}/stock`);
    revalidatePath("/warehouses");
    revalidatePath("/warehouse");
    revalidatePath("/warehouse-stock-log");
    revalidatePath("/dashboard");
    revalidatePath("/reports");
    revalidatePath("/passco");
    if (result.reportId) {
      revalidatePath(`/passco/${result.reportId}`);
    }

    if (!result.changed) {
      return { message: "No stock figures were changed." };
    }
  } catch (error) {
    return {
      message: saveErrorMessage(error, "Warehouse stock figures could not be saved."),
    };
  }

  redirect(`/warehouses/${warehouse.id}`);
}
