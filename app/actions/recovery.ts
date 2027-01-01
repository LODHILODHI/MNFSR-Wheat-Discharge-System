"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { assertWarehouseAccess, requireAppUser, requireSuperAdmin } from "@/lib/dal";
import { dateOnlyUtc, todayInKarachi } from "@/lib/datetime";
import { toDecimal } from "@/lib/decimal";
import { getUploadFile, validateImageUpload } from "@/lib/image-uploads";
import { prisma } from "@/lib/prisma";
import { resolveQuantityEntry } from "@/lib/quantity-entry";
import { saveErrorMessage } from "@/lib/save-error";
import {
  applyStockChanges,
  checkCapacity,
  deltasForQuantityIn,
  lockWarehouse,
  quantityToStoredLine,
  reverseSourceStock,
  runStockTransaction,
} from "@/lib/stock";
import { collectUploadFiles, saveUploads, validateUploads } from "@/lib/uploads";
import { recoverySchemaFor, type RecoveryFormState } from "@/lib/validations/recovery";

function karachiStamp(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
    .format(date)
    .replaceAll("-", "");
}

function attachmentKind(mimeType: string) {
  return mimeType.startsWith("image/") ? ("PHOTO" as const) : ("DOCUMENT" as const);
}

export async function createRecoveryAction(
  _prev: RecoveryFormState,
  formData: FormData,
): Promise<RecoveryFormState> {
  const user = await requireAppUser();
  const warehouseId =
    user.role === "ADMIN" ? user.warehouseId ?? "" : String(formData.get("warehouseId") ?? "");

  const requireAllFields = user.role !== "SUPER_ADMIN";
  const parsed = recoverySchemaFor(requireAllFields).safeParse({
    warehouseId,
    wheatType: formData.get("wheatType"),
    recoveredFromName: formData.get("recoveredFromName"),
    recoveredFromFather: formData.get("recoveredFromFather"),
    recoveredFromCnic: formData.get("recoveredFromCnic"),
    recoveredFromPhone: formData.get("recoveredFromPhone"),
    recoveredFromAddress: formData.get("recoveredFromAddress"),
    recoveryDate: formData.get("recoveryDate"),
    place: formData.get("place"),
    reason: formData.get("reason"),
    firCaseNumber: formData.get("firCaseNumber") || undefined,
    recoveringOfficerName: formData.get("recoveringOfficerName"),
    remarks: formData.get("remarks") || undefined,
    goodUnit: formData.get("goodUnit"),
    goodQuantity: String(formData.get("goodQuantity") ?? ""),
    goodBagWeightKg: String(formData.get("goodBagWeightKg") ?? ""),
    goodBags: String(formData.get("goodBags") ?? ""),
    damagedUnit: formData.get("damagedUnit"),
    damagedQuantity: String(formData.get("damagedQuantity") ?? ""),
    damagedBagWeightKg: String(formData.get("damagedBagWeightKg") ?? ""),
    damagedBags: String(formData.get("damagedBags") ?? ""),
    confirmLocked: formData.get("confirmLocked"),
  });

  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  const good = resolveQuantityEntry(
    {
      unit: parsed.data.goodUnit,
      quantity: parsed.data.goodQuantity ?? "",
      bagWeightKg: parsed.data.goodBagWeightKg ?? "",
      bags: parsed.data.goodBags ?? "",
    },
    { label: "Good quantity", allowZero: true },
  );
  if (!good.ok) {
    return { errors: { goodQuantity: [good.message] } };
  }

  const damaged = resolveQuantityEntry(
    {
      unit: parsed.data.damagedUnit,
      quantity: parsed.data.damagedQuantity ?? "",
      bagWeightKg: parsed.data.damagedBagWeightKg ?? "",
      bags: parsed.data.damagedBags ?? "",
    },
    { label: "Damaged quantity", allowZero: true },
  );
  if (!damaged.ok) {
    return { errors: { damagedQuantity: [damaged.message] } };
  }

  if (good.kg <= 0 && damaged.kg <= 0) {
    return { errors: { goodQuantity: ["Enter a good or damaged quantity greater than 0."] } };
  }

  const recoveryDate = parsed.data.recoveryDate || todayInKarachi();
  if (recoveryDate > todayInKarachi()) {
    return { errors: { recoveryDate: ["Recovery date cannot be in the future."] } };
  }

  try {
    assertWarehouseAccess(user, parsed.data.warehouseId);
  } catch {
    return { message: "You do not have access to this warehouse." };
  }

  const cnicImage = getUploadFile(formData, "cnicImage");
  if (cnicImage) {
    const cnicError = await validateImageUpload(cnicImage, "CNIC image");
    if (cnicError) {
      return { message: cnicError };
    }
  }

  const attachments = collectUploadFiles(formData, "attachments");
  const uploadError = await validateUploads(attachments);
  if (uploadError) {
    return { message: uploadError };
  }

  const goodKg = toDecimal(good.kg);
  const damagedKg = toDecimal(damaged.kg);
  const totalKg = goodKg.add(damagedKg).toDecimalPlaces(3);
  const goodLine = quantityToStoredLine({
    kg: goodKg,
    unit: good.unit,
    bagWeightKg: good.bagWeightKg,
    bags: good.bags,
  });
  const damagedLine = quantityToStoredLine({
    kg: damagedKg,
    unit: damaged.unit,
    bagWeightKg: damaged.bagWeightKg,
    bags: damaged.bags,
  });
  const goodBags = good.unit === "BAGS" && good.bags ? good.bags : 0;
  const damagedBags = damaged.unit === "BAGS" && damaged.bags ? damaged.bags : 0;
  const deltas = [
    ...deltasForQuantityIn(parsed.data.wheatType, goodKg, "GOOD"),
    ...deltasForQuantityIn(parsed.data.wheatType, damagedKg, "DAMAGED"),
  ];

  let recoveryId = "";

  try {
    const savedCnic = cnicImage ? (await saveUploads([cnicImage], "recovery"))[0] : null;
    const savedAttachments =
      attachments.length > 0 ? await saveUploads(attachments, "recovery") : [];
    const reviewedBySuperAdmin = user.role === "SUPER_ADMIN";

    recoveryId = await runStockTransaction(async (tx) => {
      const warehouse = await lockWarehouse(tx, parsed.data.warehouseId);

      if (!warehouse.isActive) {
        throw new Error("This warehouse is inactive.");
      }

      if (!warehouse.setupCompletedAt || !warehouse.capacityMt) {
        throw new Error("Complete warehouse setup before recording recovery.");
      }

      const capacity = await checkCapacity(
        tx,
        warehouse.id,
        toDecimal(warehouse.capacityMt),
        totalKg,
      );

      const stamp = karachiStamp();
      const todayCount = await tx.recovery.count({
        where: {
          warehouseId: warehouse.id,
          recoveryNumber: { startsWith: `RC-${warehouse.code}-${stamp}-` },
        },
      });
      const recoveryNumber = `RC-${warehouse.code}-${stamp}-${String(todayCount + 1).padStart(4, "0")}`;

      const recovery = await tx.recovery.create({
        data: {
          warehouseId: warehouse.id,
          wheatType: parsed.data.wheatType,
          recoveryNumber,
          recoveredFromName: parsed.data.recoveredFromName,
          recoveredFromFather: parsed.data.recoveredFromFather,
          recoveredFromCnic: parsed.data.recoveredFromCnic,
          recoveredFromPhone: parsed.data.recoveredFromPhone,
          recoveredFromAddress: parsed.data.recoveredFromAddress,
          recoveryDate: dateOnlyUtc(recoveryDate),
          place: parsed.data.place,
          reason: parsed.data.reason,
          firCaseNumber: parsed.data.firCaseNumber,
          recoveringOfficerName: parsed.data.recoveringOfficerName,
          remarks: parsed.data.remarks,
          goodBags,
          goodKg,
          damagedBags,
          damagedKg,
          goodUnit: good.unit,
          damagedUnit: damaged.unit,
          goodBagWeightKg: good.bagWeightKg,
          damagedBagWeightKg: damaged.bagWeightKg,
          createdById: user.id,
          reviewedAt: reviewedBySuperAdmin ? new Date() : null,
          reviewedById: reviewedBySuperAdmin ? user.id : null,
          lines: {
            create: [
              ...(goodKg.gt(0)
                ? [
                    {
                      bagWeightKg: goodLine.bagWeightKg,
                      numberOfBags: goodLine.numberOfBags,
                      totalKg: goodLine.totalKg,
                      condition: "GOOD" as const,
                    },
                  ]
                : []),
              ...(damagedKg.gt(0)
                ? [
                    {
                      bagWeightKg: damagedLine.bagWeightKg,
                      numberOfBags: damagedLine.numberOfBags,
                      totalKg: damagedLine.totalKg,
                      condition: "DAMAGED" as const,
                    },
                  ]
                : []),
            ],
          },
        },
      });

      await applyStockChanges(tx, {
        warehouseId: warehouse.id,
        userId: user.id,
        sourceType: "RECOVERY",
        sourceId: recovery.id,
        deltas,
      });

      const files = [
        ...(savedCnic ? [{ ...savedCnic, kind: "CNIC" as const }] : []),
        ...savedAttachments.map((file) => ({
          ...file,
          kind: attachmentKind(file.mimeType),
        })),
      ];

      if (files.length > 0) {
        await tx.attachment.createMany({
          data: files.map((file) => ({
            entityType: "RECOVERY" as const,
            entityId: recovery.id,
            kind: file.kind,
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
          entityType: "recovery",
          entityId: recovery.id,
          newValues: {
            recoveryNumber,
            warehouseId: warehouse.id,
            wheatType: parsed.data.wheatType,
            goodBags,
            goodKg: goodKg.toFixed(3),
            damagedBags,
            damagedKg: damagedKg.toFixed(3),
            goodUnit: good.unit,
            damagedUnit: damaged.unit,
            overCapacity: capacity.overCapacity,
          },
        },
      });

      return recovery.id;
    });
  } catch (error) {
    return {
      message: saveErrorMessage(error, "Recovery could not be saved."),
    };
  }

  revalidatePath("/recovery");
  revalidatePath("/dashboard");
  revalidatePath("/warehouse");
  revalidatePath("/warehouses");
  revalidatePath("/reports");
  revalidatePath(`/warehouses/${parsed.data.warehouseId}`);
  revalidatePath(`/warehouses/${parsed.data.warehouseId}/stock`);
  redirect(`/recovery/${recoveryId}`);
}

export async function markRecoveryReviewedAction(formData: FormData) {
  const user = await requireSuperAdmin();
  const recoveryId = String(formData.get("recoveryId") ?? "");

  if (!recoveryId) {
    return;
  }

  const recovery = await prisma.recovery.findUnique({
    where: { id: recoveryId },
    select: { id: true, reviewedAt: true, status: true },
  });

  if (!recovery || recovery.status !== "ACTIVE" || recovery.reviewedAt) {
    return;
  }

  await prisma.recovery.update({
    where: { id: recovery.id },
    data: {
      reviewedAt: new Date(),
      reviewedById: user.id,
    },
  });

  await prisma.auditLog.create({
    data: {
      userId: user.id,
      action: "UPDATE",
      entityType: "recovery",
      entityId: recovery.id,
      newValues: { reviewed: true },
    },
  });

  revalidatePath("/recovery");
  revalidatePath(`/recovery/${recovery.id}`);
  revalidatePath("/dashboard");
}

function revalidateRecoveryPaths(recoveryId?: string, warehouseIds: string[] = []) {
  revalidatePath("/recovery");
  revalidatePath("/dashboard");
  revalidatePath("/warehouse");
  revalidatePath("/warehouses");
  revalidatePath("/reports");
  for (const warehouseId of warehouseIds) {
    revalidatePath(`/warehouses/${warehouseId}`);
    revalidatePath(`/warehouses/${warehouseId}/stock`);
  }
  if (recoveryId) {
    revalidatePath(`/recovery/${recoveryId}`);
  }
}

export async function updateRecoveryAction(
  _prev: RecoveryFormState,
  formData: FormData,
): Promise<RecoveryFormState> {
  const user = await requireSuperAdmin();
  const recoveryId = String(formData.get("recoveryId") ?? "");
  if (!recoveryId) {
    return { message: "Recovery record is missing." };
  }

  const existing = await prisma.recovery.findUnique({
    where: { id: recoveryId },
  });
  if (!existing || existing.status !== "ACTIVE") {
    return { message: "This recovery cannot be edited." };
  }

  const parsed = recoverySchemaFor(false).safeParse({
    warehouseId: formData.get("warehouseId"),
    wheatType: formData.get("wheatType"),
    recoveredFromName: formData.get("recoveredFromName"),
    recoveredFromFather: formData.get("recoveredFromFather"),
    recoveredFromCnic: formData.get("recoveredFromCnic"),
    recoveredFromPhone: formData.get("recoveredFromPhone"),
    recoveredFromAddress: formData.get("recoveredFromAddress"),
    recoveryDate: formData.get("recoveryDate"),
    place: formData.get("place"),
    reason: formData.get("reason"),
    firCaseNumber: formData.get("firCaseNumber") || undefined,
    recoveringOfficerName: formData.get("recoveringOfficerName"),
    remarks: formData.get("remarks") || undefined,
    goodUnit: formData.get("goodUnit"),
    goodQuantity: String(formData.get("goodQuantity") ?? ""),
    goodBagWeightKg: String(formData.get("goodBagWeightKg") ?? ""),
    goodBags: String(formData.get("goodBags") ?? ""),
    damagedUnit: formData.get("damagedUnit"),
    damagedQuantity: String(formData.get("damagedQuantity") ?? ""),
    damagedBagWeightKg: String(formData.get("damagedBagWeightKg") ?? ""),
    damagedBags: String(formData.get("damagedBags") ?? ""),
    confirmLocked: formData.get("confirmLocked"),
  });

  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  const good = resolveQuantityEntry(
    {
      unit: parsed.data.goodUnit,
      quantity: parsed.data.goodQuantity ?? "",
      bagWeightKg: parsed.data.goodBagWeightKg ?? "",
      bags: parsed.data.goodBags ?? "",
    },
    { label: "Good quantity", allowZero: true },
  );
  if (!good.ok) {
    return { errors: { goodQuantity: [good.message] } };
  }

  const damaged = resolveQuantityEntry(
    {
      unit: parsed.data.damagedUnit,
      quantity: parsed.data.damagedQuantity ?? "",
      bagWeightKg: parsed.data.damagedBagWeightKg ?? "",
      bags: parsed.data.damagedBags ?? "",
    },
    { label: "Damaged quantity", allowZero: true },
  );
  if (!damaged.ok) {
    return { errors: { damagedQuantity: [damaged.message] } };
  }

  if (good.kg <= 0 && damaged.kg <= 0) {
    return { errors: { goodQuantity: ["Enter a good or damaged quantity greater than 0."] } };
  }

  const recoveryDate = parsed.data.recoveryDate || todayInKarachi();
  if (recoveryDate > todayInKarachi()) {
    return { errors: { recoveryDate: ["Recovery date cannot be in the future."] } };
  }

  const cnicImage = getUploadFile(formData, "cnicImage");
  if (cnicImage) {
    const cnicError = await validateImageUpload(cnicImage, "CNIC image");
    if (cnicError) {
      return { message: cnicError };
    }
  }

  const attachments = collectUploadFiles(formData, "attachments");
  const uploadError = await validateUploads(attachments);
  if (uploadError) {
    return { message: uploadError };
  }

  const goodKg = toDecimal(good.kg);
  const damagedKg = toDecimal(damaged.kg);
  const totalKg = goodKg.add(damagedKg).toDecimalPlaces(3);
  const goodLine = quantityToStoredLine({
    kg: goodKg,
    unit: good.unit,
    bagWeightKg: good.bagWeightKg,
    bags: good.bags,
  });
  const damagedLine = quantityToStoredLine({
    kg: damagedKg,
    unit: damaged.unit,
    bagWeightKg: damaged.bagWeightKg,
    bags: damaged.bags,
  });
  const goodBags = good.unit === "BAGS" && good.bags ? good.bags : 0;
  const damagedBags = damaged.unit === "BAGS" && damaged.bags ? damaged.bags : 0;
  const deltas = [
    ...deltasForQuantityIn(parsed.data.wheatType, goodKg, "GOOD"),
    ...deltasForQuantityIn(parsed.data.wheatType, damagedKg, "DAMAGED"),
  ];

  try {
    const savedCnic = cnicImage ? (await saveUploads([cnicImage], "recovery"))[0] : null;
    const savedAttachments =
      attachments.length > 0 ? await saveUploads(attachments, "recovery") : [];

    await runStockTransaction(async (tx) => {
      const warehouseIds = [...new Set([existing.warehouseId, parsed.data.warehouseId])].sort();
      for (const warehouseId of warehouseIds) {
        await lockWarehouse(tx, warehouseId);
      }

      const warehouse = await tx.warehouse.findUnique({
        where: { id: parsed.data.warehouseId },
      });
      if (!warehouse?.isActive) {
        throw new Error("This warehouse is inactive.");
      }
      if (!warehouse.setupCompletedAt || !warehouse.capacityMt) {
        throw new Error("Complete warehouse setup before recording recovery.");
      }

      await reverseSourceStock(tx, {
        warehouseId: existing.warehouseId,
        userId: user.id,
        sourceType: "RECOVERY",
        sourceId: existing.id,
      });

      await checkCapacity(tx, warehouse.id, toDecimal(warehouse.capacityMt), totalKg);

      await tx.recoveryLine.deleteMany({ where: { recoveryId: existing.id } });
      await tx.recovery.update({
        where: { id: existing.id },
        data: {
          warehouseId: warehouse.id,
          wheatType: parsed.data.wheatType,
          recoveredFromName: parsed.data.recoveredFromName,
          recoveredFromFather: parsed.data.recoveredFromFather,
          recoveredFromCnic: parsed.data.recoveredFromCnic,
          recoveredFromPhone: parsed.data.recoveredFromPhone,
          recoveredFromAddress: parsed.data.recoveredFromAddress,
          recoveryDate: dateOnlyUtc(recoveryDate),
          place: parsed.data.place,
          reason: parsed.data.reason,
          firCaseNumber: parsed.data.firCaseNumber,
          recoveringOfficerName: parsed.data.recoveringOfficerName,
          remarks: parsed.data.remarks,
          goodBags,
          goodKg,
          damagedBags,
          damagedKg,
          goodUnit: good.unit,
          damagedUnit: damaged.unit,
          goodBagWeightKg: good.bagWeightKg,
          damagedBagWeightKg: damaged.bagWeightKg,
          lines: {
            create: [
              ...(goodKg.gt(0)
                ? [
                    {
                      bagWeightKg: goodLine.bagWeightKg,
                      numberOfBags: goodLine.numberOfBags,
                      totalKg: goodLine.totalKg,
                      condition: "GOOD" as const,
                    },
                  ]
                : []),
              ...(damagedKg.gt(0)
                ? [
                    {
                      bagWeightKg: damagedLine.bagWeightKg,
                      numberOfBags: damagedLine.numberOfBags,
                      totalKg: damagedLine.totalKg,
                      condition: "DAMAGED" as const,
                    },
                  ]
                : []),
            ],
          },
        },
      });

      await applyStockChanges(tx, {
        warehouseId: warehouse.id,
        userId: user.id,
        sourceType: "RECOVERY",
        sourceId: existing.id,
        deltas,
      });

      const files = [
        ...(savedCnic ? [{ ...savedCnic, kind: "CNIC" as const }] : []),
        ...savedAttachments.map((file) => ({
          ...file,
          kind: attachmentKind(file.mimeType),
        })),
      ];

      if (files.length > 0) {
        await tx.attachment.createMany({
          data: files.map((file) => ({
            entityType: "RECOVERY" as const,
            entityId: existing.id,
            kind: file.kind,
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
          action: "UPDATE",
          entityType: "recovery",
          entityId: existing.id,
          oldValues: {
            warehouseId: existing.warehouseId,
            wheatType: existing.wheatType,
            goodKg: existing.goodKg.toFixed(3),
            damagedKg: existing.damagedKg.toFixed(3),
          },
          newValues: {
            warehouseId: warehouse.id,
            wheatType: parsed.data.wheatType,
            recoveryDate,
            goodKg: goodKg.toFixed(3),
            damagedKg: damagedKg.toFixed(3),
          },
        },
      });
    });
  } catch (error) {
    return {
      message: saveErrorMessage(error, "Recovery could not be updated."),
    };
  }

  revalidateRecoveryPaths(recoveryId, [existing.warehouseId, parsed.data.warehouseId]);
  redirect(`/recovery/${recoveryId}`);
}

export async function deleteRecoveryAction(
  _prev: RecoveryFormState,
  formData: FormData,
): Promise<RecoveryFormState> {
  const user = await requireSuperAdmin();
  const recoveryId = String(formData.get("recoveryId") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();

  if (!recoveryId) {
    return { message: "Recovery record is missing." };
  }

  const existing = await prisma.recovery.findUnique({
    where: { id: recoveryId },
  });

  if (!existing || existing.status !== "ACTIVE") {
    return { message: "This recovery cannot be deleted." };
  }

  try {
    await runStockTransaction(async (tx) => {
      await lockWarehouse(tx, existing.warehouseId);
      await reverseSourceStock(tx, {
        warehouseId: existing.warehouseId,
        userId: user.id,
        sourceType: "RECOVERY",
        sourceId: existing.id,
      });

      await tx.recovery.update({
        where: { id: existing.id },
        data: {
          status: "VOIDED",
          voidedById: user.id,
          voidedAt: new Date(),
          voidReason: reason || "Deleted by Super Admin",
        },
      });

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "VOID",
          entityType: "recovery",
          entityId: existing.id,
          newValues: { status: "VOIDED", reason: reason || "Deleted by Super Admin" },
        },
      });
    });
  } catch (error) {
    return {
      message: saveErrorMessage(error, "Recovery could not be deleted."),
    };
  }

  revalidateRecoveryPaths(recoveryId, [existing.warehouseId]);
  redirect("/recovery");
}
