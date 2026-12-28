"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePasswordChanged, assertWarehouseAccess } from "@/lib/dal";
import {
  parseJsonField,
  warehouseSetupSchema,
  type StockFormState,
} from "@/lib/validations/stock";
import {
  assertCapacity,
  applyStockChanges,
  lockWarehouse,
  openingLinesToDeltas,
  runStockTransaction,
  sumDeltaKg,
} from "@/lib/stock";
import { toDecimal } from "@/lib/decimal";

export async function completeWarehouseSetupAction(
  _prev: StockFormState,
  formData: FormData,
): Promise<StockFormState> {
  const user = await requirePasswordChanged();
  const openingLines = parseJsonField(formData.get("openingLines"));

  if (openingLines === null) {
    return { message: "Opening stock lines could not be read." };
  }

  const parsed = warehouseSetupSchema.safeParse({
    warehouseId: formData.get("warehouseId"),
    capacityMt: formData.get("capacityMt"),
    inChargeName: formData.get("inChargeName"),
    inChargePhone: formData.get("inChargePhone"),
    openingLines,
    confirmLocked: formData.get("confirmLocked"),
  });

  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  try {
    assertWarehouseAccess(user, parsed.data.warehouseId);
  } catch {
    return { message: "You do not have access to this warehouse." };
  }

  const deltas = openingLinesToDeltas(parsed.data.openingLines);
  const incomingKg = sumDeltaKg(deltas);

  try {
    await runStockTransaction(async (tx) => {
      const warehouse = await lockWarehouse(tx, parsed.data.warehouseId);

      if (!warehouse.isActive) {
        throw new Error("This warehouse is inactive.");
      }

      if (warehouse.setupCompletedAt) {
        throw new Error("Warehouse setup is already locked.");
      }

      await assertCapacity(
        tx,
        warehouse.id,
        toDecimal(parsed.data.capacityMt),
        incomingKg,
      );

      await tx.warehouse.update({
        where: { id: warehouse.id },
        data: {
          capacityMt: parsed.data.capacityMt,
          inChargeName: parsed.data.inChargeName,
          inChargePhone: parsed.data.inChargePhone,
          setupCompletedAt: new Date(),
          setupCompletedById: user.id,
          setupSnapshot: {
            capacityMt: parsed.data.capacityMt,
            inChargeName: parsed.data.inChargeName,
            inChargePhone: parsed.data.inChargePhone,
            openingLines: parsed.data.openingLines,
            openingKg: incomingKg.toFixed(3),
          },
        },
      });

      if (deltas.length > 0) {
        await applyStockChanges(tx, {
          warehouseId: warehouse.id,
          userId: user.id,
          sourceType: "OPENING_STOCK",
          sourceId: warehouse.id,
          deltas,
        });
      }

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "SETUP",
          entityType: "warehouse",
          entityId: warehouse.id,
          newValues: {
            capacityMt: parsed.data.capacityMt,
            inChargeName: parsed.data.inChargeName,
            inChargePhone: parsed.data.inChargePhone,
            openingLines: parsed.data.openingLines,
            openingKg: incomingKg.toFixed(3),
          },
        },
      });
    });
  } catch (error) {
    return {
      message:
        error instanceof Error ? error.message : "Warehouse setup could not be saved.",
    };
  }

  revalidatePath("/dashboard");
  revalidatePath("/warehouse");
  revalidatePath("/warehouses");
  revalidatePath(`/warehouses/${parsed.data.warehouseId}`);
  revalidatePath("/stock-in");

  if (user.role === "SUPER_ADMIN") {
    redirect(`/warehouses/${parsed.data.warehouseId}`);
  }

  redirect("/warehouse");
}
