import { redirect } from "next/navigation";
import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { CreateComplaintButton } from "@/components/create-complaint-button";
import { SetupCallout, StockLedgerTable, StockSummaryCards } from "@/components/stock-panels";
import { WarehouseStockPosition } from "@/components/warehouse-stock-position";
import { WarehouseTabs } from "@/components/warehouse-tabs";
import { Card, PageHeader } from "@/components/ui";
import { requireAppUser } from "@/lib/dal";
import { passcoZoneName } from "@/lib/passco-calc";
import {
  getCanonicalPasscoReport,
  getLatestPasscoZoneForUser,
  getWarehouseForUser,
  getWarehouseStockOverview,
  listComplaintTargets,
  listComplaintsForUser,
  listDispatchesForUser,
  listRecoveriesForUser,
} from "@/lib/queries";

export const instant = false;

export default async function MyWarehousePage(props: PageProps<"/warehouse">) {
  await io();
  const user = await requireAppUser();

  if (user.role === "SUPER_ADMIN") {
    redirect("/warehouses");
  }

  if (!user.warehouseId) {
    return (
      <AppShell user={user} title="My warehouse">
        <Card>
          <p className="text-sm text-muted">
            This admin account is not assigned to a warehouse.
          </p>
        </Card>
      </AppShell>
    );
  }

  const warehouse = await getWarehouseForUser(user, user.warehouseId);

  if (!warehouse) {
    return (
      <AppShell user={user} title="My warehouse">
        <Card>
          <p className="text-sm text-muted">Warehouse not found.</p>
        </Card>
      </AppShell>
    );
  }

  const passcoReport = await getCanonicalPasscoReport();
  const searchParams = await props.searchParams;
  const [overview, passcoZone, dispatches, recoveries, complaints, targets] =
    await Promise.all([
      getWarehouseStockOverview(warehouse.id),
      passcoReport
        ? getLatestPasscoZoneForUser(user, warehouse.id, passcoReport.id)
        : Promise.resolve(null),
      listDispatchesForUser(user, warehouse.id),
      listRecoveriesForUser(user, warehouse.id),
      listComplaintsForUser(user, warehouse.id),
      listComplaintTargets(user),
    ]);
  const displayName = passcoZone?.zone ?? passcoZoneName(warehouse);
  const movements = overview.ledger.filter((entry) => entry.sourceType !== "OPENING_STOCK");

  return (
    <AppShell user={user} title="My warehouse" wide>
      <PageHeader
        eyebrow={warehouse.code}
        title={displayName}
        description={`${warehouse.district}, ${warehouse.province}`}
      />

      <WarehouseTabs
        dispatches={dispatches}
        recoveries={recoveries}
        complaints={complaints}
        stockOutHref="/stock-out/new"
        recoveryHref="/recovery/new"
        complaintAction={
          <CreateComplaintButton
            dispatches={targets.dispatches}
            recoveries={targets.recoveries}
            warehouses={targets.warehouses}
            defaultOpen={searchParams.create === "1"}
          />
        }
        overview={
          <div className="space-y-6">
            <Card>
              <h3 className="mb-5 text-lg font-semibold">Warehouse profile</h3>
              <dl className="grid gap-4 md:grid-cols-2">
                <Item label="Code" value={warehouse.code} />
                <Item label="Province" value={warehouse.province} />
                <Item label="District" value={warehouse.district} />
              </dl>
            </Card>

            {!warehouse.setupCompletedAt ? (
              <SetupCallout href="/warehouse/setup" warehouseName={displayName} />
            ) : (
              <section className="space-y-4">
                <div>
                  <p className="section-kicker">Current stock</p>
                  <h3 className="mt-1 text-lg font-semibold">Warehouse stock</h3>
                  <p className="mt-1 text-sm text-muted">
                    Stock Out updates Dispatch and reduces Closing. Recovery good wheat updates Opening and Closing. Loss heads stay until Super Admin edits stock figures.
                  </p>
                </div>
                {passcoZone ? (
                  <WarehouseStockPosition
                    zone={passcoZone}
                    localKg={overview.totals.localKg}
                    importedKg={overview.totals.importedKg}
                    damagedKg={overview.totals.damagedKg}
                  />
                ) : (
                  <StockSummaryCards
                    localKg={overview.totals.localKg}
                    importedKg={overview.totals.importedKg}
                    damagedKg={overview.totals.damagedKg}
                  />
                )}
                <StockLedgerTable entries={movements} />
              </section>
            )}
          </div>
        }
      />
    </AppShell>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-mint/60 px-4 py-3">
      <dt className="text-xs font-medium tracking-wide text-muted uppercase">{label}</dt>
      <dd className="mt-1 font-medium">{value}</dd>
    </div>
  );
}
