"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireSuperAdmin } from "@/lib/dal";
import { writeAuditLog } from "@/lib/audit";
import {
  warehouseSchema,
  warehouseUpdateSchema,
  type FormState,
} from "@/lib/validations/warehouse";

export async function createWarehouseAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireSuperAdmin();
  const parsed = warehouseSchema.safeParse({
    name: formData.get("name"),
    code: formData.get("code"),
    province: formData.get("province"),
    district: formData.get("district"),
    address: formData.get("address"),
  });

  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  const existing = await prisma.warehouse.findUnique({
    where: { code: parsed.data.code },
  });
  if (existing) {
    return { errors: { code: ["This warehouse code is already in use."] } };
  }

  const warehouse = await prisma.warehouse.create({
    data: {
      ...parsed.data,
      createdById: user.id,
    },
  });

  await writeAuditLog({
    userId: user.id,
    action: "CREATE",
    entityType: "warehouse",
    entityId: warehouse.id,
    newValues: parsed.data,
  });

  revalidatePath("/warehouses");
  revalidatePath("/dashboard");
  redirect(`/warehouses/${warehouse.id}`);
}

export async function updateWarehouseAction(
  warehouseId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireSuperAdmin();
  const parsed = warehouseUpdateSchema.safeParse({
    name: formData.get("name"),
    province: formData.get("province"),
    district: formData.get("district"),
    address: formData.get("address"),
  });

  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  const current = await prisma.warehouse.findUnique({ where: { id: warehouseId } });
  if (!current) {
    return { message: "Warehouse not found." };
  }

  const warehouse = await prisma.warehouse.update({
    where: { id: warehouseId },
    data: parsed.data,
  });

  await writeAuditLog({
    userId: user.id,
    action: "UPDATE",
    entityType: "warehouse",
    entityId: warehouse.id,
    oldValues: {
      name: current.name,
      province: current.province,
      district: current.district,
      address: current.address,
    },
    newValues: parsed.data,
  });

  revalidatePath("/warehouses");
  revalidatePath(`/warehouses/${warehouseId}`);
  return { success: "Warehouse details updated." };
}
