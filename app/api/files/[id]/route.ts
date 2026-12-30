import { getCurrentUser } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { readStoredUpload } from "@/lib/uploads";

export const instant = false;

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return new Response("Unauthorized", { status: 401 });
  }

  const { id } = await context.params;
  const attachment = await prisma.attachment.findUnique({ where: { id } });

  if (!attachment) {
    return new Response("Not found", { status: 404 });
  }

  let warehouseId: string | null = null;

  if (attachment.entityType === "STOCK_IN") {
    const stockIn = await prisma.stockIn.findUnique({
      where: { id: attachment.entityId },
      select: { warehouseId: true },
    });
    warehouseId = stockIn?.warehouseId ?? null;
  } else if (attachment.entityType === "DISPATCH") {
    const dispatch = await prisma.dispatch.findUnique({
      where: { id: attachment.entityId },
      select: { warehouseId: true },
    });
    warehouseId = dispatch?.warehouseId ?? null;
  } else if (attachment.entityType === "DISPATCH_VEHICLE") {
    const vehicle = await prisma.dispatchVehicle.findUnique({
      where: { id: attachment.entityId },
      select: { dispatch: { select: { warehouseId: true } } },
    });
    warehouseId = vehicle?.dispatch.warehouseId ?? null;
  } else if (attachment.entityType === "COMPLAINT") {
    const complaint = await prisma.complaint.findUnique({
      where: { id: attachment.entityId },
      select: { warehouseId: true },
    });
    warehouseId = complaint?.warehouseId ?? null;
  } else if (attachment.entityType === "RECOVERY") {
    const recovery = await prisma.recovery.findUnique({
      where: { id: attachment.entityId },
      select: { warehouseId: true },
    });
    warehouseId = recovery?.warehouseId ?? null;
  }

  if (!warehouseId) {
    return new Response("Not found", { status: 404 });
  }

  if (user.role !== "SUPER_ADMIN" && user.warehouseId !== warehouseId) {
    return new Response("Forbidden", { status: 403 });
  }

  try {
    const bytes = await readStoredUpload(attachment.storedPath);
    return new Response(bytes, {
      headers: {
        "Content-Type": attachment.mimeType,
        "Content-Disposition": `inline; filename="${attachment.originalName.replaceAll('"', "")}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return new Response("File missing", { status: 404 });
  }
}
