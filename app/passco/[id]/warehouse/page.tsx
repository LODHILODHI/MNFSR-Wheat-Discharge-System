import { notFound, redirect } from "next/navigation";
import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { PasscoZoneForm } from "@/components/passco-zone-form";
import { ButtonLink, Card, PageHeader } from "@/components/ui";
import { assertWarehouseAccess, requireAppUser } from "@/lib/dal";
import { decimalString } from "@/lib/decimal";
import { getCanonicalPasscoReport, getPasscoStockReportForUser, getPasscoZoneForUser } from "@/lib/queries";
import { prisma } from "@/lib/prisma";
import { PASSCO_INPUT_FIELDS, type PasscoInputFigures } from "@/lib/passco-calc";

export const instant = false;

export default async function PasscoWarehouseFiguresPage(
  props: PageProps<"/passco/[id]/warehouse">,
) {
  await io();
  const user = await requireAppUser();
  const { id } = await props.params;
  const searchParams = await props.searchParams;
  const canonical = await getCanonicalPasscoReport();
  if (!canonical || canonical.id !== id) {
    notFound();
  }

  const report = await getPasscoStockReportForUser(user, id);

  if (!report) {
    notFound();
  }

  if (user.role === "ADMIN" && !user.warehouseId) {
    redirect("/passco");
  }

  const requestedWarehouseId = Array.isArray(searchParams.warehouseId)
    ? searchParams.warehouseId[0]
    : searchParams.warehouseId;
  const warehouseId =
    user.role === "ADMIN" ? user.warehouseId! : requestedWarehouseId || "";

  if (user.role === "ADMIN" && requestedWarehouseId && requestedWarehouseId !== user.warehouseId) {
    redirect(`/passco/${report.id}/warehouse`);
  }

  const warehouses =
    user.role === "SUPER_ADMIN"
      ? await prisma.warehouse.findMany({
          orderBy: { name: "asc" },
          select: { id: true, code: true, name: true },
        })
      : await prisma.warehouse.findMany({
          where: { id: user.warehouseId! },
          select: { id: true, code: true, name: true },
        });

  if (warehouseId) {
    try {
      assertWarehouseAccess(user, warehouseId);
    } catch {
      redirect(`/passco/${report.id}`);
    }

    if (!warehouses.some((warehouse) => warehouse.id === warehouseId)) {
      redirect(`/passco/${report.id}/warehouse`);
    }
  }

  const zone = warehouseId
    ? await getPasscoZoneForUser(user, warehouseId, report.id)
    : null;

  const initialValues = zone
    ? (Object.fromEntries(
        PASSCO_INPUT_FIELDS.map((field) => [field, decimalString(zone[field])]),
      ) as PasscoInputFigures)
    : undefined;

  return (
    <AppShell user={user} title="PASSCO figures" wide>
      <PageHeader
        eyebrow="PASSCO"
        title={zone ? "Edit warehouse figures" : "Add warehouse figures"}
        description="Enter local and imported values. Totals, losses, and closing calculate automatically."
        actions={
          <ButtonLink href={`/passco/${report.id}`} variant="secondary">
            Back to report
          </ButtonLink>
        }
      />
      <Card>
        <PasscoZoneForm
          key={warehouseId || "new"}
          reportId={report.id}
          warehouseId={warehouseId}
          warehouses={warehouses}
          lockWarehouse={user.role === "ADMIN"}
          initialValues={initialValues}
        />
      </Card>
    </AppShell>
  );
}
