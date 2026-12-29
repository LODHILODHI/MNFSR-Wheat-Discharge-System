"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { assertWarehouseAccess, requireAppUser, requireSuperAdmin } from "@/lib/dal";
import { writeAuditLog } from "@/lib/audit";
import { dateOnlyUtc } from "@/lib/datetime";
import {
  PASSCO_CLOSING_FORMULA,
  PASSCO_INPUT_FIELDS,
  PASSCO_LOSSES_FORMULA,
  PASSCO_SOURCE,
  PASSCO_UNIT,
  calculatePasscoFigures,
  parsePasscoInputs,
  passcoZoneName,
} from "@/lib/passco-calc";
import { nextPasscoSrNo, recalculatePasscoReportTotals } from "@/lib/passco-store";
import {
  passcoReportSchema,
  type PasscoFormState,
} from "@/lib/validations/passco";

function revalidatePassco(reportId?: string) {
  revalidatePath("/passco");
  revalidatePath("/warehouses");
  revalidatePath("/warehouse");
  revalidatePath("/reports");
  revalidatePath("/dashboard");
  if (reportId) {
    revalidatePath(`/passco/${reportId}`);
  }
}

function fieldErrors(errors: Record<string, string | undefined>) {
  return Object.fromEntries(
    Object.entries(errors)
      .filter((entry): entry is [string, string] => Boolean(entry[1]))
      .map(([key, value]) => [key, [value]]),
  );
}

export async function createPasscoReportAction(
  _prev: PasscoFormState,
  _formData: FormData,
): Promise<PasscoFormState> {
  await requireSuperAdmin();
  return { message: "PASSCO report is closed. Stock changes come from Stock Out and Recovery." };
}

export async function updatePasscoReportAction(
  reportId: string,
  _prev: PasscoFormState,
  formData: FormData,
): Promise<PasscoFormState> {
  const user = await requireSuperAdmin();
  const parsed = passcoReportSchema.safeParse({
    source: formData.get("source"),
    stockDate: formData.get("stockDate"),
    openingCarriedFrom: formData.get("openingCarriedFrom"),
  });

  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  const canonical = await prisma.passcoStockReport.findFirst({
    orderBy: { stockDate: "asc" },
    select: { id: true },
  });
  if (!canonical || canonical.id !== reportId) {
    return { message: "Only the stored PASSCO report can be edited." };
  }

  const report = await prisma.passcoStockReport.findUnique({ where: { id: reportId } });
  if (!report) {
    return { message: "PASSCO report not found." };
  }

  const stockDate = dateOnlyUtc(parsed.data.stockDate);
  const duplicate = await prisma.passcoStockReport.findFirst({
    where: { stockDate, id: { not: reportId } },
    select: { id: true },
  });
  if (duplicate) {
    return { errors: { stockDate: ["A PASSCO report already exists for this stock date."] } };
  }

  await prisma.passcoStockReport.update({
    where: { id: reportId },
    data: {
      source: parsed.data.source,
      stockDate,
      openingCarriedFrom: dateOnlyUtc(parsed.data.openingCarriedFrom),
    },
  });

  await writeAuditLog({
    userId: user.id,
    action: "UPDATE",
    entityType: "passco_report",
    entityId: reportId,
    oldValues: {
      source: report.source,
      stockDate: report.stockDate.toISOString().slice(0, 10),
      openingCarriedFrom: report.openingCarriedFrom.toISOString().slice(0, 10),
    },
    newValues: parsed.data,
  });

  revalidatePassco(reportId);
  redirect(`/passco/${reportId}`);
}

export async function savePasscoZoneAction(
  _prev: PasscoFormState,
  formData: FormData,
): Promise<PasscoFormState> {
  const user = await requireAppUser();
  const reportId = String(formData.get("reportId") ?? "");
  const requestedWarehouseId = String(formData.get("warehouseId") ?? "");
  const warehouseId =
    user.role === "ADMIN" ? user.warehouseId ?? "" : requestedWarehouseId;

  if (!reportId || !warehouseId) {
    return { message: "Select a warehouse for this PASSCO report." };
  }

  try {
    assertWarehouseAccess(user, warehouseId);
  } catch {
    return { message: "You can save PASSCO figures only for your assigned warehouse." };
  }

  const parsedInputs = parsePasscoInputs(
    Object.fromEntries(PASSCO_INPUT_FIELDS.map((field) => [field, String(formData.get(field) ?? "")])),
  );
  if (!parsedInputs.figures) {
    return { errors: fieldErrors(parsedInputs.errors) };
  }

  const [canonical, report, warehouse] = await Promise.all([
    prisma.passcoStockReport.findFirst({
      orderBy: { stockDate: "asc" },
      select: { id: true },
    }),
    prisma.passcoStockReport.findUnique({ where: { id: reportId }, select: { id: true } }),
    prisma.warehouse.findUnique({
      where: { id: warehouseId },
      select: { id: true, name: true, district: true, code: true },
    }),
  ]);

  if (!canonical || canonical.id !== reportId || !report) {
    return { message: "Only the stored PASSCO report can be edited." };
  }
  if (!warehouse) {
    return { message: "Warehouse not found." };
  }

  const figures = calculatePasscoFigures(parsedInputs.figures);
  const zoneName = passcoZoneName(warehouse);

  const saved = await prisma.$transaction(async (tx) => {
    const existing = await tx.passcoZonePosition.findFirst({
      where: { reportId, warehouseId },
    });

    if (existing) {
      const updated = await tx.passcoZonePosition.update({
        where: { id: existing.id },
        data: {
          zone: zoneName,
          ...figures,
        },
      });
      await recalculatePasscoReportTotals(tx, reportId);
      return { zone: updated, created: false };
    }

    const zoneTaken = await tx.passcoZonePosition.findFirst({
      where: { reportId, zone: zoneName },
      select: { id: true },
    });
    if (zoneTaken) {
      throw new Error("This zone is already on the selected PASSCO report.");
    }

    const created = await tx.passcoZonePosition.create({
      data: {
        reportId,
        warehouseId,
        srNo: await nextPasscoSrNo(tx, reportId),
        zone: zoneName,
        ...figures,
      },
    });
    await recalculatePasscoReportTotals(tx, reportId);
    return { zone: created, created: true };
  }).catch((error: unknown) => {
    if (error instanceof Error) {
      return error;
    }
    throw error;
  });

  if (saved instanceof Error) {
    return { message: saved.message };
  }

  await writeAuditLog({
    userId: user.id,
    action: saved.created ? "CREATE" : "UPDATE",
    entityType: "passco_zone",
    entityId: saved.zone.id,
    newValues: {
      reportId,
      warehouseId,
      warehouseCode: warehouse.code,
      ...figures,
    },
  });

  revalidatePassco(reportId);
  redirect(`/passco/${reportId}`);
}

export async function deletePasscoZoneAction(formData: FormData) {
  const user = await requireAppUser();
  const zoneId = String(formData.get("zoneId") ?? "");
  const zone = await prisma.passcoZonePosition.findUnique({
    where: { id: zoneId },
    select: { id: true, reportId: true, warehouseId: true, zone: true },
  });

  if (!zone?.warehouseId) {
    redirect("/passco");
  }

  const canonical = await prisma.passcoStockReport.findFirst({
    orderBy: { stockDate: "asc" },
    select: { id: true },
  });
  if (!canonical || canonical.id !== zone.reportId) {
    redirect("/passco");
  }

  try {
    assertWarehouseAccess(user, zone.warehouseId);
  } catch {
    redirect("/passco");
  }

  await prisma.$transaction(async (tx) => {
    await tx.passcoZonePosition.delete({ where: { id: zone.id } });
    await recalculatePasscoReportTotals(tx, zone.reportId);
  });

  await writeAuditLog({
    userId: user.id,
    action: "UPDATE",
    entityType: "passco_zone",
    entityId: zone.id,
    reason: "PASSCO warehouse figures removed",
    oldValues: { reportId: zone.reportId, warehouseId: zone.warehouseId, zone: zone.zone },
  });

  revalidatePassco(zone.reportId);
  redirect(`/passco/${zone.reportId}`);
}

export async function deletePasscoReportAction(formData: FormData) {
  await requireSuperAdmin();
  const reportId = String(formData.get("reportId") ?? "");
  const report = await prisma.passcoStockReport.findUnique({
    where: { id: reportId },
    select: { id: true },
  });

  redirect(report ? `/passco/${report.id}` : "/passco");
}
