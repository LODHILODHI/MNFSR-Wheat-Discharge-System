"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireProvinceUser, requireSuperAdmin } from "@/lib/dal";
import { toDecimal } from "@/lib/decimal";
import { hashPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";
import { resolveQuantityEntry, type ResolvedQuantityEntry } from "@/lib/quantity-entry";
import {
  createProvinceUserSchema,
  deactivateProvinceUserSchema,
  provinceReceiptSchema,
  type ProvinceFormState,
} from "@/lib/validations/province";

function parseVehicles(formData: FormData) {
  const raw = formData.get("vehicles");
  if (typeof raw !== "string" || !raw) {
    return null;
  }

  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

export async function createProvinceUserAction(
  _prev: ProvinceFormState,
  formData: FormData,
): Promise<ProvinceFormState> {
  const actor = await requireSuperAdmin();
  const parsed = createProvinceUserSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
    province: formData.get("province"),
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

  const activeUser = await prisma.user.findFirst({
    where: {
      role: "PROVINCE",
      isActive: true,
      activeProvince: parsed.data.province,
    },
  });
  if (activeUser) {
    return { message: "This province already has an active user." };
  }

  const passwordHash = await hashPassword(parsed.data.password);

  try {
    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: parsed.data.name,
          email: parsed.data.email,
          passwordHash,
          role: "PROVINCE",
          province: parsed.data.province,
          activeProvince: parsed.data.province,
          mustChangePassword: true,
          isActive: true,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: "CREATE",
          entityType: "user",
          entityId: user.id,
          newValues: {
            name: user.name,
            email: user.email,
            role: user.role,
            province: user.province,
          },
        },
      });

      return user;
    });

    revalidatePath("/users");
    return { success: `Province account created for ${created.email}.` };
  } catch {
    return { message: "Could not create the province user. This province may already have an active user." };
  }
}

export async function deactivateProvinceUserAction(
  _prev: ProvinceFormState,
  formData: FormData,
): Promise<ProvinceFormState> {
  const actor = await requireSuperAdmin();
  const parsed = deactivateProvinceUserSchema.safeParse({
    userId: formData.get("userId"),
    reason: formData.get("reason"),
  });

  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  const user = await prisma.user.findUnique({ where: { id: parsed.data.userId } });
  if (!user || user.role !== "PROVINCE") {
    return { message: "Province account not found." };
  }
  if (!user.isActive) {
    return { message: "This province user is already inactive." };
  }

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: {
        isActive: false,
        activeProvince: null,
        deactivatedAt: new Date(),
      },
    });
    await tx.session.deleteMany({ where: { userId: user.id } });
    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "DEACTIVATE",
        entityType: "user",
        entityId: user.id,
        oldValues: {
          isActive: true,
          province: user.province,
          activeProvince: user.activeProvince,
        },
        newValues: {
          isActive: false,
          province: user.province,
          activeProvince: null,
        },
        reason: parsed.data.reason,
      },
    });
  });

  revalidatePath("/users");
  return { success: "Province user deactivated. Historical receipts were kept." };
}

export async function acknowledgeDispatchAction(
  _prev: ProvinceFormState,
  formData: FormData,
): Promise<ProvinceFormState> {
  const user = await requireProvinceUser();
  const parsed = provinceReceiptSchema.safeParse({
    dispatchId: formData.get("dispatchId"),
    remarks: formData.get("remarks") || undefined,
    vehicles: parseVehicles(formData),
    confirmLocked: formData.get("confirmLocked"),
  });

  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  const dispatch = await prisma.dispatch.findUnique({
    where: { id: parsed.data.dispatchId },
    include: {
      vehicles: { orderBy: { sortOrder: "asc" } },
      receipt: { select: { id: true } },
    },
  });

  if (!dispatch || dispatch.destinationProvince !== user.province) {
    return { message: "This Stock Out is not assigned to your province." };
  }
  if (dispatch.status !== "ACTIVE") {
    return { message: "This Stock Out is no longer active." };
  }
  if (dispatch.receipt) {
    return { message: "This Stock Out has already been acknowledged." };
  }
  if (dispatch.vehicles.length === 0) {
    return { message: "This Stock Out has no vehicle records to acknowledge." };
  }

  const submittedIds = new Set(parsed.data.vehicles.map((vehicle) => vehicle.dispatchVehicleId));
  if (
    submittedIds.size !== dispatch.vehicles.length ||
    dispatch.vehicles.some((vehicle) => !submittedIds.has(vehicle.id))
  ) {
    return { errors: { vehicles: ["Enter the received quantity for every vehicle."] } };
  }

  const lines: Array<{
    dispatchVehicleId: string;
    sentKg: ReturnType<typeof toDecimal>;
    received: ResolvedQuantityEntry;
    damaged: ResolvedQuantityEntry;
    reason?: string;
  }> = [];

  for (const vehicle of dispatch.vehicles) {
    const submitted = parsed.data.vehicles.find((item) => item.dispatchVehicleId === vehicle.id);
    if (!submitted) {
      return { errors: { vehicles: ["Enter the received quantity for every vehicle."] } };
    }

    const received = resolveQuantityEntry(
      {
        unit: submitted.receivedUnit,
        quantity: submitted.receivedQuantity ?? "",
        bagWeightKg: submitted.receivedBagWeightKg ?? "",
        bags: submitted.receivedBags ?? "",
      },
      { label: `Vehicle ${vehicle.sortOrder} received quantity`, allowZero: true },
    );
    if (!received.ok) {
      return { errors: { vehicles: [received.message] } };
    }

    const damaged = resolveQuantityEntry(
      {
        unit: submitted.damagedUnit,
        quantity: submitted.damagedQuantity ?? "",
        bagWeightKg: submitted.damagedBagWeightKg ?? "",
        bags: submitted.damagedBags ?? "",
      },
      { label: `Vehicle ${vehicle.sortOrder} damaged quantity`, allowZero: true },
    );
    if (!damaged.ok) {
      return { errors: { vehicles: [damaged.message] } };
    }

    const sentKg = Number(vehicle.quantityKg.toString());
    if (received.kg > sentKg) {
      return {
        errors: {
          vehicles: [`Vehicle ${vehicle.sortOrder} received quantity cannot be more than the sent quantity.`],
        },
      };
    }
    if (damaged.kg > received.kg) {
      return {
        errors: {
          vehicles: [`Vehicle ${vehicle.sortOrder} damaged quantity cannot be more than the received quantity.`],
        },
      };
    }

    const needsReason = received.kg !== sentKg || damaged.kg > 0;
    const reason = submitted.reason?.trim() ?? "";
    if (needsReason && reason.length < 5) {
      return {
        errors: {
          vehicles: [
            `Vehicle ${vehicle.sortOrder} needs a reason when the received quantity is short or some wheat is damaged.`,
          ],
        },
      };
    }

    lines.push({
      dispatchVehicleId: vehicle.id,
      sentKg: toDecimal(vehicle.quantityKg),
      received,
      damaged,
      reason: needsReason ? reason : undefined,
    });
  }

  const receivedKg = lines.reduce((sum, line) => sum.add(toDecimal(line.received.kg)), toDecimal(0));
  const damagedKg = lines.reduce((sum, line) => sum.add(toDecimal(line.damaged.kg)), toDecimal(0));

  try {
    await prisma.$transaction(async (tx) => {
      const receipt = await tx.dispatchReceipt.create({
        data: {
          dispatchId: dispatch.id,
          province: user.province!,
          sentKg: dispatch.releasedKg,
          receivedKg,
          damagedKg,
          remarks: parsed.data.remarks,
          receivedById: user.id,
          vehicles: {
            create: lines.map((line) => ({
              dispatchVehicleId: line.dispatchVehicleId,
              sentKg: line.sentKg,
              receivedKg: toDecimal(line.received.kg),
              receivedUnit: line.received.unit,
              receivedBagWeightKg: line.received.bagWeightKg,
              receivedBags: line.received.bags,
              damagedKg: toDecimal(line.damaged.kg),
              damagedUnit: line.damaged.unit,
              damagedBagWeightKg: line.damaged.bagWeightKg,
              damagedBags: line.damaged.bags,
              reason: line.reason,
            })),
          },
        },
      });

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "CREATE",
          entityType: "dispatch_receipt",
          entityId: receipt.id,
          newValues: {
            dispatchId: dispatch.id,
            challanNumber: dispatch.challanNumber,
            province: user.province,
            sentKg: dispatch.releasedKg.toFixed(3),
            receivedKg: receivedKg.toFixed(3),
            damagedKg: damagedKg.toFixed(3),
          },
        },
      });
    });
  } catch {
    return { message: "Receipt could not be saved. It may already have been acknowledged." };
  }

  revalidatePath("/province");
  revalidatePath(`/province/${dispatch.id}`);
  revalidatePath("/stock-out");
  revalidatePath(`/stock-out/${dispatch.id}`);
  revalidatePath("/warehouse");
  revalidatePath("/warehouses");
  revalidatePath("/dashboard");
  redirect(`/province/${dispatch.id}`);
}
