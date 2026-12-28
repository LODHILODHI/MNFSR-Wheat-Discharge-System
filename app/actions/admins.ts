"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/password";
import { requireSuperAdmin } from "@/lib/dal";
import {
  createAdminSchema,
  deactivateAdminSchema,
  replaceAdminSchema,
} from "@/lib/validations/admin";
import type { FormState } from "@/lib/validations/warehouse";

async function assertWarehouseAvailable(warehouseId: string) {
  const warehouse = await prisma.warehouse.findUnique({
    where: { id: warehouseId },
  });
  if (!warehouse) {
    return { error: "Warehouse not found." };
  }

  const activeAdmin = await prisma.user.findFirst({
    where: {
      role: "ADMIN",
      isActive: true,
      activeWarehouseId: warehouseId,
    },
  });

  if (activeAdmin) {
    return { error: "This warehouse already has an active admin." };
  }

  return { warehouse };
}

export async function createAdminAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const actor = await requireSuperAdmin();
  const parsed = createAdminSchema.safeParse({
    name: formData.get("name"),
    fatherName: formData.get("fatherName"),
    cnic: formData.get("cnic"),
    phone: formData.get("phone"),
    designation: formData.get("designation"),
    email: formData.get("email"),
    password: formData.get("password"),
    warehouseId: formData.get("warehouseId"),
  });

  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  const emailTaken = await prisma.user.findUnique({
    where: { email: parsed.data.email },
  });
  if (emailTaken) {
    return { errors: { email: ["This email is already in use."] } };
  }

  const cnicTaken = await prisma.user.findUnique({
    where: { cnic: parsed.data.cnic },
  });
  if (cnicTaken) {
    return { errors: { cnic: ["This CNIC is already in use."] } };
  }

  const availability = await assertWarehouseAvailable(parsed.data.warehouseId);
  if ("error" in availability && availability.error) {
    return { message: availability.error };
  }

  const passwordHash = await hashPassword(parsed.data.password);

  try {
    const admin = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name: parsed.data.name,
          fatherName: parsed.data.fatherName,
          cnic: parsed.data.cnic,
          phone: parsed.data.phone,
          designation: parsed.data.designation,
          email: parsed.data.email,
          passwordHash,
          role: "ADMIN",
          warehouseId: parsed.data.warehouseId,
          activeWarehouseId: parsed.data.warehouseId,
          mustChangePassword: true,
          isActive: true,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: "CREATE",
          entityType: "user",
          entityId: created.id,
          newValues: {
            name: created.name,
            fatherName: created.fatherName,
            cnic: created.cnic,
            phone: created.phone,
            designation: created.designation,
            email: created.email,
            role: created.role,
            warehouseId: created.warehouseId,
          },
        },
      });

      return created;
    });

    revalidatePath("/users");
    revalidatePath("/warehouses");
    revalidatePath(`/warehouses/${parsed.data.warehouseId}`);
    revalidatePath("/dashboard");
    return { success: `Admin account created for ${admin.email}.` };
  } catch {
    return { message: "Could not create the admin. The warehouse may already have an active admin." };
  }
}

export async function deactivateAdminAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const actor = await requireSuperAdmin();
  const parsed = deactivateAdminSchema.safeParse({
    userId: formData.get("userId"),
    reason: formData.get("reason"),
  });

  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  const admin = await prisma.user.findUnique({ where: { id: parsed.data.userId } });
  if (!admin || admin.role !== "ADMIN") {
    return { message: "Admin account not found." };
  }
  if (!admin.isActive) {
    return { message: "This admin is already inactive." };
  }

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: admin.id },
      data: {
        isActive: false,
        activeWarehouseId: null,
        deactivatedAt: new Date(),
      },
    });
    await tx.session.deleteMany({ where: { userId: admin.id } });
    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "DEACTIVATE",
        entityType: "user",
        entityId: admin.id,
        oldValues: {
          isActive: true,
          warehouseId: admin.warehouseId,
          activeWarehouseId: admin.activeWarehouseId,
        },
        newValues: {
          isActive: false,
          warehouseId: admin.warehouseId,
          activeWarehouseId: null,
        },
        reason: parsed.data.reason,
      },
    });
  });

  revalidatePath("/users");
  revalidatePath("/warehouses");
  if (admin.warehouseId) {
    revalidatePath(`/warehouses/${admin.warehouseId}`);
  }
  revalidatePath("/dashboard");
  return { success: "Admin deactivated. Historical records were kept." };
}

export async function replaceAdminAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const actor = await requireSuperAdmin();
  const parsed = replaceAdminSchema.safeParse({
    name: formData.get("name"),
    fatherName: formData.get("fatherName"),
    cnic: formData.get("cnic"),
    phone: formData.get("phone"),
    designation: formData.get("designation"),
    email: formData.get("email"),
    password: formData.get("password"),
    warehouseId: formData.get("warehouseId"),
  });

  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  const emailTaken = await prisma.user.findUnique({
    where: { email: parsed.data.email },
  });
  if (emailTaken) {
    return { errors: { email: ["This email is already in use."] } };
  }

  const cnicTaken = await prisma.user.findUnique({
    where: { cnic: parsed.data.cnic },
  });
  if (cnicTaken) {
    return { errors: { cnic: ["This CNIC is already in use."] } };
  }

  const currentAdmin = await prisma.user.findFirst({
    where: {
      role: "ADMIN",
      isActive: true,
      activeWarehouseId: parsed.data.warehouseId,
    },
  });

  if (!currentAdmin) {
    return { message: "This warehouse does not have an active admin to replace." };
  }

  const passwordHash = await hashPassword(parsed.data.password);

  try {
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: currentAdmin.id },
        data: {
          isActive: false,
          activeWarehouseId: null,
          deactivatedAt: new Date(),
        },
      });
      await tx.session.deleteMany({ where: { userId: currentAdmin.id } });

      const created = await tx.user.create({
        data: {
          name: parsed.data.name,
          fatherName: parsed.data.fatherName,
          cnic: parsed.data.cnic,
          phone: parsed.data.phone,
          designation: parsed.data.designation,
          email: parsed.data.email,
          passwordHash,
          role: "ADMIN",
          warehouseId: parsed.data.warehouseId,
          activeWarehouseId: parsed.data.warehouseId,
          mustChangePassword: true,
          isActive: true,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: "REPLACE_ADMIN",
          entityType: "warehouse",
          entityId: parsed.data.warehouseId,
          oldValues: {
            adminId: currentAdmin.id,
            email: currentAdmin.email,
          },
          newValues: {
            adminId: created.id,
            email: created.email,
            cnic: created.cnic,
            designation: created.designation,
          },
          reason: "Admin replaced by super admin",
        },
      });
    });
  } catch {
    return { message: "Could not replace the admin. Try again." };
  }

  revalidatePath("/users");
  revalidatePath("/warehouses");
  revalidatePath(`/warehouses/${parsed.data.warehouseId}`);
  revalidatePath("/dashboard");
  return { success: "Admin replaced. The previous account remains in history." };
}
