"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { assertWarehouseAccess, requireAppUser, requireSuperAdmin } from "@/lib/dal";
import { dateOnlyUtc, todayInKarachi } from "@/lib/datetime";
import { toDecimal } from "@/lib/decimal";
import { getUploadFile, validateImageUpload } from "@/lib/image-uploads";
import { prisma } from "@/lib/prisma";
import {
  applyStockChanges,
  checkCapacity,
  lockWarehouse,
  recoveryLinesToDeltas,
  runStockTransaction,
} from "@/lib/stock";
import { collectUploadFiles, saveUploads, validateUploads } from "@/lib/uploads";
import { recoverySchema, type RecoveryFormState } from "@/lib/validations/recovery";
import { parseJsonField } from "@/lib/validations/stock";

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
  const lines = parseJsonField(formData.get("lines"));

  if (lines === null) {
    return { message: "Bag lines could not be read." };
  }

  const warehouseId =
    user.role === "ADMIN" ? user.warehouseId ?? "" : String(formData.get("warehouseId") ?? "");

  const parsed = recoverySchema.safeParse({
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
    lines,
    confirmLocked: formData.get("confirmLocked"),
  });

  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  if (parsed.data.recoveryDate > todayInKarachi()) {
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

  const deltas = recoveryLinesToDeltas(parsed.data.wheatType, parsed.data.lines);
  const goodLines = parsed.data.lines.filter((line) => line.condition === "GOOD");
  const damagedLines = parsed.data.lines.filter((line) => line.condition === "DAMAGED");
  const goodBags = goodLines.reduce((total, line) => total + line.numberOfBags, 0);
  const damagedBags = damagedLines.reduce((total, line) => total + line.numberOfBags, 0);
  const goodKg = goodLines.reduce(
    (total, line) => total.add(toDecimal(line.bagWeightKg).mul(line.numberOfBags)),
    toDecimal(0),
  );
  const damagedKg = damagedLines.reduce(
    (total, line) => total.add(toDecimal(line.bagWeightKg).mul(line.numberOfBags)),
    toDecimal(0),
  );
  const totalKg = goodKg.add(damagedKg).toDecimalPlaces(3);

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
          recoveryDate: dateOnlyUtc(parsed.data.recoveryDate),
          place: parsed.data.place,
          reason: parsed.data.reason,
          firCaseNumber: parsed.data.firCaseNumber,
          recoveringOfficerName: parsed.data.recoveringOfficerName,
          remarks: parsed.data.remarks,
          goodBags,
          goodKg,
          damagedBags,
          damagedKg,
          createdById: user.id,
          reviewedAt: reviewedBySuperAdmin ? new Date() : null,
          reviewedById: reviewedBySuperAdmin ? user.id : null,
          lines: {
            create: parsed.data.lines.map((line) => ({
              bagWeightKg: line.bagWeightKg,
              numberOfBags: line.numberOfBags,
              totalKg: toDecimal(line.bagWeightKg).mul(line.numberOfBags).toDecimalPlaces(3),
              condition: line.condition,
            })),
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
            overCapacity: capacity.overCapacity,
            lines: parsed.data.lines,
          },
        },
      });

      return recovery.id;
    });
  } catch (error) {
    return {
      message:
        error instanceof Error ? error.message : "Recovery could not be saved.",
    };
  }

  revalidatePath("/recovery");
  revalidatePath("/dashboard");
  revalidatePath("/warehouse");
  revalidatePath("/warehouses");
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
