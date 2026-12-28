"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSuperAdmin } from "@/lib/dal";
import { dateOnlyUtc, todayInKarachi } from "@/lib/datetime";
import {
  parseJsonField,
  stockInSchema,
  type StockFormState,
} from "@/lib/validations/stock";
import {
  assertCapacity,
  applyStockChanges,
  lockWarehouse,
  runStockTransaction,
  stockInLinesToDeltas,
  sumDeltaBags,
  sumDeltaKg,
} from "@/lib/stock";
import { collectUploadFiles, saveUploads, validateUploads } from "@/lib/uploads";
import { toDecimal } from "@/lib/decimal";

export async function createStockInAction(
  _prev: StockFormState,
  formData: FormData,
): Promise<StockFormState> {
  const user = await requireSuperAdmin();
  const lines = parseJsonField(formData.get("lines"));

  if (lines === null) {
    return { message: "Bag lines could not be read." };
  }

  const parsed = stockInSchema.safeParse({
    warehouseId: formData.get("warehouseId"),
    wheatType: formData.get("wheatType"),
    sourceReference: formData.get("sourceReference"),
    stockInDate: formData.get("stockInDate"),
    remarks: formData.get("remarks") || undefined,
    lines,
    confirmLocked: formData.get("confirmLocked"),
  });

  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  if (parsed.data.stockInDate > todayInKarachi()) {
    return { errors: { stockInDate: ["Stock-in date cannot be in the future."] } };
  }

  const files = collectUploadFiles(formData, "documents");
  const uploadError = await validateUploads(files);
  if (uploadError) {
    return { message: uploadError };
  }

  const deltas = stockInLinesToDeltas(parsed.data.wheatType, parsed.data.lines);
  const totalKg = sumDeltaKg(deltas);
  const totalBags = sumDeltaBags(deltas);

  let stockInId = "";

  try {
    const savedFiles = files.length > 0 ? await saveUploads(files, "stock-in") : [];

    stockInId = await runStockTransaction(async (tx) => {
      const warehouse = await lockWarehouse(tx, parsed.data.warehouseId);

      if (!warehouse.isActive) {
        throw new Error("This warehouse is inactive.");
      }

      if (!warehouse.setupCompletedAt || !warehouse.capacityMt) {
        throw new Error(
          "Complete warehouse setup before recording Stock In for this warehouse.",
        );
      }

      await assertCapacity(
        tx,
        warehouse.id,
        toDecimal(warehouse.capacityMt),
        totalKg,
      );

      const stockIn = await tx.stockIn.create({
        data: {
          warehouseId: warehouse.id,
          wheatType: parsed.data.wheatType,
          sourceReference: parsed.data.sourceReference,
          stockInDate: dateOnlyUtc(parsed.data.stockInDate),
          remarks: parsed.data.remarks,
          totalBags,
          totalKg,
          createdById: user.id,
          lines: {
            create: parsed.data.lines.map((line) => ({
              bagWeightKg: line.bagWeightKg,
              numberOfBags: line.numberOfBags,
              totalKg: toDecimal(line.bagWeightKg).mul(line.numberOfBags).toDecimalPlaces(3),
            })),
          },
        },
      });

      await applyStockChanges(tx, {
        warehouseId: warehouse.id,
        userId: user.id,
        sourceType: "STOCK_IN",
        sourceId: stockIn.id,
        deltas,
      });

      if (savedFiles.length > 0) {
        await tx.attachment.createMany({
          data: savedFiles.map((file) => ({
            entityType: "STOCK_IN" as const,
            entityId: stockIn.id,
            kind: "DOCUMENT" as const,
            storedPath: file.storedPath,
            originalName: file.originalName,
            mimeType: file.mimeType,
            sizeBytes: file.sizeBytes,
            uploadedById: user.id,
          })),
        });
      }

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "CREATE",
          entityType: "stock_in",
          entityId: stockIn.id,
          newValues: {
            warehouseId: warehouse.id,
            wheatType: parsed.data.wheatType,
            sourceReference: parsed.data.sourceReference,
            stockInDate: parsed.data.stockInDate,
            totalBags,
            totalKg: totalKg.toFixed(3),
            lines: parsed.data.lines,
          },
        },
      });

      return stockIn.id;
    });
  } catch (error) {
    return {
      message:
        error instanceof Error ? error.message : "Stock In could not be saved.",
    };
  }

  revalidatePath("/stock-in");
  revalidatePath("/dashboard");
  revalidatePath("/warehouses");
  revalidatePath(`/warehouses/${parsed.data.warehouseId}`);
  revalidatePath("/warehouse");
  redirect(`/stock-in/${stockInId}`);
}
