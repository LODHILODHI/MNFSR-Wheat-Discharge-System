"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { assertWarehouseAccess, requireAppUser, requireSuperAdmin } from "@/lib/dal";
import { collectUploadFiles, saveUploads, validateUploads } from "@/lib/uploads";
import {
  complaintRejectSchema,
  complaintReplySchema,
  complaintResolveSchema,
  complaintSchema,
  type ComplaintFormState,
} from "@/lib/validations/complaint";

async function resolveTarget(
  userWarehouseId: string | null,
  role: "SUPER_ADMIN" | "ADMIN",
  targetType: "DISPATCH" | "RECOVERY" | "WAREHOUSE_SETUP",
  targetId: string,
) {
  if (targetType === "DISPATCH") {
    const dispatch = await prisma.dispatch.findUnique({
      where: { id: targetId },
      select: { id: true, warehouseId: true, status: true },
    });
    if (!dispatch || dispatch.status !== "ACTIVE") {
      return { error: "Stock Out record not found." };
    }
    if (role === "ADMIN" && dispatch.warehouseId !== userWarehouseId) {
      return { error: "You can complain only about your own warehouse records." };
    }
    return { warehouseId: dispatch.warehouseId };
  }

  if (targetType === "RECOVERY") {
    const recovery = await prisma.recovery.findUnique({
      where: { id: targetId },
      select: { id: true, warehouseId: true, status: true },
    });
    if (!recovery || recovery.status !== "ACTIVE") {
      return { error: "Recovery record not found." };
    }
    if (role === "ADMIN" && recovery.warehouseId !== userWarehouseId) {
      return { error: "You can complain only about your own warehouse records." };
    }
    return { warehouseId: recovery.warehouseId };
  }

  const warehouse = await prisma.warehouse.findUnique({
    where: { id: targetId },
    select: { id: true, setupCompletedAt: true },
  });
  if (!warehouse?.setupCompletedAt) {
    return { error: "Warehouse setup record not found." };
  }
  if (role === "ADMIN" && warehouse.id !== userWarehouseId) {
    return { error: "You can complain only about your own warehouse setup." };
  }
  return { warehouseId: warehouse.id };
}

export async function createComplaintAction(
  _prev: ComplaintFormState,
  formData: FormData,
): Promise<ComplaintFormState> {
  const user = await requireAppUser();
  if (user.role !== "ADMIN") {
    return { message: "Only a warehouse admin can raise a complaint." };
  }

  const parsed = complaintSchema.safeParse({
    targetType: formData.get("targetType"),
    targetId: formData.get("targetId"),
    description: formData.get("description"),
    correctValues: formData.get("correctValues"),
  });

  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  const target = await resolveTarget(
    user.warehouseId,
    user.role,
    parsed.data.targetType,
    parsed.data.targetId,
  );
  if ("error" in target) {
    return { message: target.error };
  }

  const files = collectUploadFiles(formData, "attachment");
  const uploadError = await validateUploads(files);
  if (uploadError) {
    return { message: uploadError };
  }

  const saved = files.length > 0 ? await saveUploads(files, "complaint") : [];

  const complaint = await prisma.complaint.create({
    data: {
      warehouseId: target.warehouseId,
      raisedById: user.id,
      targetType: parsed.data.targetType,
      targetId: parsed.data.targetId,
      description: parsed.data.description,
      correctValues: { text: parsed.data.correctValues },
      messages: {
        create: {
          userId: user.id,
          message: parsed.data.description,
        },
      },
    },
  });

  if (saved.length > 0) {
    await prisma.attachment.createMany({
      data: saved.map((file) => ({
        entityType: "COMPLAINT" as const,
        entityId: complaint.id,
        kind: "DOCUMENT" as const,
        storedPath: file.storedPath,
        originalName: file.originalName,
        mimeType: file.mimeType,
        sizeBytes: file.sizeBytes,
        uploadedById: user.id,
      })),
    });
  }

  await prisma.auditLog.create({
    data: {
      userId: user.id,
      action: "COMPLAINT_CREATE",
      entityType: "complaint",
      entityId: complaint.id,
      newValues: {
        targetType: parsed.data.targetType,
        targetId: parsed.data.targetId,
        description: parsed.data.description,
      },
    },
  });

  revalidatePath("/complaints");
  redirect(`/complaints/${complaint.id}`);
}

export async function replyComplaintAction(
  _prev: ComplaintFormState,
  formData: FormData,
): Promise<ComplaintFormState> {
  const user = await requireAppUser();
  const parsed = complaintReplySchema.safeParse({
    complaintId: formData.get("complaintId"),
    message: formData.get("message"),
  });

  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  const complaint = await prisma.complaint.findUnique({
    where: { id: parsed.data.complaintId },
  });
  if (!complaint) {
    return { message: "Complaint not found." };
  }

  try {
    assertWarehouseAccess(user, complaint.warehouseId);
  } catch {
    return { message: "You do not have access to this complaint." };
  }

  if (complaint.status !== "PENDING") {
    return { message: "This complaint is closed." };
  }

  await prisma.complaintMessage.create({
    data: {
      complaintId: complaint.id,
      userId: user.id,
      message: parsed.data.message,
    },
  });

  await prisma.auditLog.create({
    data: {
      userId: user.id,
      action: "COMPLAINT_REPLY",
      entityType: "complaint",
      entityId: complaint.id,
      newValues: { message: parsed.data.message },
    },
  });

  revalidatePath(`/complaints/${complaint.id}`);
  return { success: "Reply saved." };
}

export async function resolveComplaintAction(
  _prev: ComplaintFormState,
  formData: FormData,
): Promise<ComplaintFormState> {
  const user = await requireSuperAdmin();
  const parsed = complaintResolveSchema.safeParse({
    complaintId: formData.get("complaintId"),
    resolutionNote: formData.get("resolutionNote"),
  });

  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  const complaint = await prisma.complaint.findUnique({
    where: { id: parsed.data.complaintId },
  });
  if (!complaint) {
    return { message: "Complaint not found." };
  }
  if (complaint.status !== "PENDING") {
    return { message: "This complaint is already closed." };
  }

  await prisma.complaint.update({
    where: { id: complaint.id },
    data: {
      status: "RESOLVED",
      resolutionNote: parsed.data.resolutionNote,
      resolvedById: user.id,
      resolvedAt: new Date(),
    },
  });

  await prisma.auditLog.create({
    data: {
      userId: user.id,
      action: "COMPLAINT_RESOLVE",
      entityType: "complaint",
      entityId: complaint.id,
      reason: parsed.data.resolutionNote,
    },
  });

  revalidatePath("/complaints");
  revalidatePath(`/complaints/${complaint.id}`);
  return { success: "Complaint resolved." };
}

export async function rejectComplaintAction(
  _prev: ComplaintFormState,
  formData: FormData,
): Promise<ComplaintFormState> {
  const user = await requireSuperAdmin();
  const parsed = complaintRejectSchema.safeParse({
    complaintId: formData.get("complaintId"),
    rejectReason: formData.get("rejectReason"),
  });

  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  const complaint = await prisma.complaint.findUnique({
    where: { id: parsed.data.complaintId },
  });
  if (!complaint) {
    return { message: "Complaint not found." };
  }
  if (complaint.status !== "PENDING") {
    return { message: "This complaint is already closed." };
  }

  await prisma.complaint.update({
    where: { id: complaint.id },
    data: {
      status: "REJECTED",
      rejectReason: parsed.data.rejectReason,
      resolvedById: user.id,
      resolvedAt: new Date(),
    },
  });

  await prisma.auditLog.create({
    data: {
      userId: user.id,
      action: "COMPLAINT_REJECT",
      entityType: "complaint",
      entityId: complaint.id,
      reason: parsed.data.rejectReason,
    },
  });

  revalidatePath("/complaints");
  revalidatePath(`/complaints/${complaint.id}`);
  return { success: "Complaint rejected." };
}
