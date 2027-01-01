import { notFound } from "next/navigation";
import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { WarehouseStockEditForm } from "@/components/warehouse-stock-edit-form";
import { ButtonLink, Card, PageHeader } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/dal";
import { decimalString, kgToMt } from "@/lib/decimal";
import { emptyPasscoInput, passcoZoneName, PASSCO_INPUT_FIELDS, roundPasscoMt } from "@/lib/passco-calc";
import {
  getCanonicalPasscoReport,
  getLatestPasscoZoneForUser,
  getWarehouseForUser,
  getWarehouseStockOverview,
} from "@/lib/queries";

export const instant = false;

export default async function WarehouseStockEditPage(
  props: PageProps<"/warehouses/[id]/stock">,
) {
  await io();
  const user = await requireSuperAdmin();
  const { id } = await props.params;
  const warehouse = await getWarehouseForUser(user, id);

  if (!warehouse) {
    notFound();
  }

  const passcoReport = await getCanonicalPasscoReport();
  const [overview, passcoZone] = await Promise.all([
    getWarehouseStockOverview(warehouse.id),
    passcoReport
      ? getLatestPasscoZoneForUser(user, warehouse.id, passcoReport.id)
      : Promise.resolve(null),
  ]);
  const displayName = passcoZone?.zone ?? passcoZoneName(warehouse);

  if (!warehouse.setupCompletedAt || !passcoZone) {
    return (
      <AppShell user={user} title={`Edit ${warehouse.code}`}>
        <PageHeader
          eyebrow={warehouse.code}
          title="Edit stock figures"
          description="Stock figures can be edited after warehouse setup and stored stock heads are available."
          actions={
            <ButtonLink href={`/warehouses/${warehouse.id}`} variant="secondary">
              Back to warehouse
            </ButtonLink>
          }
        />
        <Card>
          <p className="text-sm text-muted">
            This warehouse does not have stored stock figures to edit yet.
          </p>
        </Card>
      </AppShell>
    );
  }

  const initialValues = emptyPasscoInput();
  for (const field of PASSCO_INPUT_FIELDS) {
    initialValues[field] =
      roundPasscoMt(decimalString(passcoZone[field]), field.startsWith("shortageTheft")) ??
      decimalString(passcoZone[field]);
  }

  return (
    <AppShell user={user} title={`Edit ${warehouse.code}`} wide>
      <PageHeader
        eyebrow={warehouse.code}
        title={`Edit ${displayName} stock`}
        description="This form shows the latest Opening, Dispatch, and live Closing. Super Admin can correct any head. Totals calculate automatically."
        actions={
          <>
            <ButtonLink href={`/warehouses/${warehouse.id}`} variant="secondary">
              Back to warehouse
            </ButtonLink>
          </>
        }
      />
      <Card>
        <WarehouseStockEditForm
          warehouseId={warehouse.id}
          localMt={decimalString(kgToMt(overview.totals.localKg))}
          importedMt={decimalString(kgToMt(overview.totals.importedKg))}
          initialValues={initialValues}
        />
      </Card>
    </AppShell>
  );
}
