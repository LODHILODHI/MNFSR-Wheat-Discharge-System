import { redirect } from "next/navigation";
import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { CreateComplaintButton } from "@/components/create-complaint-button";
import {
  SetupCallout,
  StockBalanceTable,
  StockLedgerTable,
  StockSummaryCards,
} from "@/components/stock-panels";
import { CollapsiblePasscoSection } from "@/components/collapsible-passco-section";
import { PasscoSummaryTiles, PasscoWarehousePosition } from "@/components/passco-stock-panels";
import { WarehouseTabs } from "@/components/warehouse-tabs";
import { Card, PageHeader, StatusBadge } from "@/components/ui";
import { requireAppUser } from "@/lib/dal";
import {
  getCanonicalPasscoReport,
  getPasscoZoneForUser,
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
        ? getPasscoZoneForUser(user, warehouse.id, passcoReport.id)
        : Promise.resolve(null),
      listDispatchesForUser(user, warehouse.id),
      listRecoveriesForUser(user, warehouse.id),
      listComplaintsForUser(user, warehouse.id),
      listComplaintTargets(user),
    ]);

  return (
    <AppShell user={user} title="My warehouse" wide>
      <PageHeader
        eyebrow={warehouse.code}
        title={warehouse.name}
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
              <div className="mb-5 flex items-center justify-between gap-3">
                <h3 className="text-lg font-semibold">Warehouse profile</h3>
                <StatusBadge tone={warehouse.setupCompletedAt ? "ok" : "warn"}>
                  {warehouse.setupCompletedAt ? "Setup completed" : "Setup pending"}
                </StatusBadge>
              </div>
              <dl className="grid gap-4 md:grid-cols-2">
                <Item label="Province" value={warehouse.province} />
                <Item label="District" value={warehouse.district} />
                <Item label="Address" value={warehouse.address} />
                <Item label="In-charge" value={warehouse.inChargeName ?? "—"} />
                <Item label="In-charge phone" value={warehouse.inChargePhone ?? "—"} />
              </dl>
            </Card>

            {!warehouse.setupCompletedAt ? (
              <SetupCallout href="/warehouse/setup" warehouseName={warehouse.name} />
            ) : (
              <>
                <section className="space-y-4">
                  <div>
                    <p className="section-kicker">Current stock</p>
                    <h3 className="mt-1 text-lg font-semibold">Live warehouse stock</h3>
                    <p className="mt-1 text-sm text-muted">
                      Stock Out reduces this stock. Recovery adds to it.
                    </p>
                  </div>
                  <StockSummaryCards
                    capacityMt={warehouse.capacityMt}
                    localKg={overview.totals.localKg}
                    importedKg={overview.totals.importedKg}
                    damagedKg={overview.totals.damagedKg}
                    totalKg={overview.totals.totalKg}
                    remainingKg={overview.remainingKg}
                  />
                  <StockBalanceTable balances={overview.balances} />
                  <StockLedgerTable entries={overview.ledger} />
                </section>

                <CollapsiblePasscoSection
                  description="Original PASSCO figures for your warehouse, with the calculation check."
                  summary={passcoZone ? <PasscoSummaryTiles zone={passcoZone} /> : null}
                >
                  {passcoZone ? (
                    <PasscoWarehousePosition report={passcoZone.report} zone={passcoZone} />
                  ) : (
                    <p className="text-sm text-muted">
                      Your warehouse is not on the PASSCO report yet.
                    </p>
                  )}
                </CollapsiblePasscoSection>
              </>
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
