import Link from "next/link";
import { notFound } from "next/navigation";
import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { WarehouseForm } from "@/components/warehouse-form";
import { SetupCallout, StockLedgerTable, StockSummaryCards } from "@/components/stock-panels";
import { WarehouseStockLogTable } from "@/components/warehouse-stock-log-table";
import { WarehouseStockPosition } from "@/components/warehouse-stock-position";
import { WarehouseTabs } from "@/components/warehouse-tabs";
import { ButtonLink, Card, PageHeader, StatusBadge } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/dal";
import { passcoZoneName } from "@/lib/passco-calc";
import {
  getCanonicalPasscoReport,
  getLatestPasscoZoneForUser,
  getWarehouseForUser,
  getWarehouseStockOverview,
  listComplaintsForUser,
  listDispatchesForUser,
  listRecoveriesForUser,
  listWarehouseStockLogs,
} from "@/lib/queries";

export const instant = false;

export default async function WarehouseDetailPage(
  props: PageProps<"/warehouses/[id]">,
) {
  await io();
  const user = await requireSuperAdmin();
  const { id } = await props.params;
  const warehouse = await getWarehouseForUser(user, id);

  if (!warehouse) {
    notFound();
  }

  const activeAdmin = warehouse.users.find(
    (admin) => admin.isActive && admin.activeWarehouseId === warehouse.id,
  );
  const passcoReport = await getCanonicalPasscoReport();
  const [overview, passcoZone, dispatches, recoveries, complaints, changeLogs] = await Promise.all([
    getWarehouseStockOverview(warehouse.id),
    passcoReport
      ? getLatestPasscoZoneForUser(user, warehouse.id, passcoReport.id)
      : Promise.resolve(null),
    listDispatchesForUser(user, warehouse.id),
    listRecoveriesForUser(user, warehouse.id),
    listComplaintsForUser(user, warehouse.id),
    listWarehouseStockLogs(warehouse.id),
  ]);
  const displayName = passcoZone?.zone ?? passcoZoneName(warehouse);
  const movements = overview.ledger.filter((entry) => entry.sourceType !== "OPENING_STOCK");

  return (
    <AppShell user={user} title={warehouse.code} wide>
      <PageHeader
        eyebrow={warehouse.code}
        title={displayName}
        description={`${warehouse.district}, ${warehouse.province}`}
        actions={
          <>
            <ButtonLink href="/warehouses" variant="secondary">
              Back to warehouses
            </ButtonLink>
            <ButtonLink href="/users" variant="secondary">
              Manage admins
            </ButtonLink>
            {warehouse.setupCompletedAt ? (
              <ButtonLink href={`/warehouses/${warehouse.id}/stock`}>
                Edit stock figures
              </ButtonLink>
            ) : null}
          </>
        }
      />

      <WarehouseTabs
        dispatches={dispatches}
        recoveries={recoveries}
        complaints={complaints}
        stockOutHref={`/stock-out/new?warehouseId=${warehouse.id}`}
        recoveryHref={`/recovery/new?warehouseId=${warehouse.id}`}
        changeLogs={
          <section className="space-y-4">
            <div>
              <p className="section-kicker">Super Admin</p>
              <h3 className="mt-1 text-lg font-semibold">Change logs</h3>
              <p className="mt-1 text-sm text-muted">
                Each stock figure edit for this warehouse is recorded with the time, changed values, and who saved it.
              </p>
            </div>
            <WarehouseStockLogTable logs={changeLogs} showWarehouse={false} />
          </section>
        }
        overview={
          <div className="space-y-6">
            {!warehouse.setupCompletedAt ? (
              <SetupCallout
                href={`/warehouses/${warehouse.id}/setup`}
                warehouseName={displayName}
              />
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

            <div className="grid gap-6 xl:grid-cols-[1.3fr_0.7fr]">
              <Card>
                <h3 className="mb-4 text-lg font-semibold">Warehouse details</h3>
                <WarehouseForm
                  warehouse={{
                    id: warehouse.id,
                    name: displayName,
                    code: warehouse.code,
                    province: warehouse.province,
                    district: warehouse.district,
                    address: warehouse.address,
                  }}
                />
              </Card>

              <Card>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-semibold">Assigned admin</h3>
                    <p className="mt-1 text-sm text-muted">
                      Create or change this admin from Users.
                    </p>
                  </div>
                  <StatusBadge tone={activeAdmin ? "ok" : "warn"}>
                    {activeAdmin ? "Assigned" : "Unassigned"}
                  </StatusBadge>
                </div>

                {activeAdmin ? (
                  <div className="mt-5 rounded-2xl bg-mint/70 p-4">
                    <p className="font-medium">{activeAdmin.name}</p>
                    <p className="text-sm text-muted">{activeAdmin.email}</p>
                  </div>
                ) : (
                  <p className="mt-5 rounded-2xl bg-[#fff8ec] px-4 py-3 text-sm text-muted">
                    No active admin is assigned to this warehouse yet.
                  </p>
                )}

                <Link href="/users" className="btn btn-primary mt-5">
                  {activeAdmin ? "Open Users" : "Assign admin"}
                </Link>
              </Card>
            </div>
          </div>
        }
      />
    </AppShell>
  );
}
