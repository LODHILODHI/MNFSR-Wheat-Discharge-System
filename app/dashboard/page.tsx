import Link from "next/link";
import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { CreateWarehouseButton } from "@/components/create-warehouse-button";
import { SetupCallout, StockSummaryCards } from "@/components/stock-panels";
import { ButtonLink, Card, HeroBanner, StatCard, StatusBadge } from "@/components/ui";
import { requireAppUser } from "@/lib/dal";
import { formatKarachiDate, formatKarachiDateTime } from "@/lib/datetime";
import { formatKg, formatKgAsMt } from "@/lib/decimal";
import { getDashboardStats } from "@/lib/queries";

export const instant = false;

export default async function DashboardPage() {
  await io();
  const user = await requireAppUser();
  const stats = await getDashboardStats(user);

  if (user.role === "ADMIN") {
    const adminStats = stats?.scope === "admin" ? stats : null;
    const warehouse = adminStats?.warehouse ?? null;
    const overview = adminStats?.overview ?? null;
    const recentDispatches = adminStats?.recentDispatches ?? [];
    const recentStockIns = adminStats?.recentStockIns ?? [];
    const pendingComplaints = adminStats?.pendingComplaints ?? 0;
    const dispatchCount = adminStats?.dispatchCount ?? 0;
    const recoveryCount = adminStats?.recoveryCount ?? 0;
    const recentRecoveries = adminStats?.recentRecoveries ?? [];

    return (
      <AppShell user={user} title="Overview">
        <HeroBanner
          eyebrow="Warehouse desk"
          title={warehouse ? warehouse.name : "Warehouse overview"}
          description={
            warehouse
              ? `${warehouse.code} · ${warehouse.district}, ${warehouse.province}. Local and imported wheat stay separate.`
              : "You can access only your assigned warehouse. Local and imported wheat stay separate."
          }
        >
          <ButtonLink href="/stock-out/new" variant="light">
            New Stock Out
          </ButtonLink>
          <ButtonLink href="/recovery/new" variant="light">
            New recovery
          </ButtonLink>
          <ButtonLink href="/complaints" variant="light">
            Complaints
          </ButtonLink>
        </HeroBanner>

        {!warehouse ? (
          <Card className="mt-6">
            <p className="text-sm text-muted">
              This admin account is not assigned to a warehouse.
            </p>
          </Card>
        ) : !warehouse.setupCompletedAt ? (
          <div className="mt-6">
            <SetupCallout href="/warehouse/setup" warehouseName={warehouse.name} />
          </div>
        ) : overview ? (
          <div className="mt-6 space-y-6">
            <StockSummaryCards
              capacityMt={warehouse.capacityMt}
              localKg={overview.totals.localKg}
              importedKg={overview.totals.importedKg}
              damagedKg={overview.totals.damagedKg}
              totalKg={overview.totals.totalKg}
              remainingKg={overview.remainingKg}
            />

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard label="Stock Out records" value={String(dispatchCount)} tone="deep" />
              <StatCard label="Recovery records" value={String(recoveryCount)} tone="green" />
              <StatCard label="Pending complaints" value={String(pendingComplaints)} tone="amber" />
              <StatCard
                label="Good stock on hand"
                value={formatKgAsMt(
                  overview.totals.localKg.add(overview.totals.importedKg),
                )}
                tone="teal"
              />
            </div>

            <div className="grid gap-6 xl:grid-cols-2">
              <Card>
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-semibold">Recent Stock Out</h3>
                    <p className="text-sm text-muted">Latest dispatches from this warehouse.</p>
                  </div>
                  <ButtonLink href="/stock-out" variant="secondary">
                    View all
                  </ButtonLink>
                </div>
                {recentDispatches.length === 0 ? (
                  <p className="text-sm text-muted">No Stock Out records yet.</p>
                ) : (
                  <div className="space-y-3">
                    {recentDispatches.map((dispatch) => (
                      <Link
                        key={dispatch.id}
                        href={`/stock-out/${dispatch.id}`}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-line surface-row px-4 py-3 hover:bg-mint/70"
                      >
                        <div>
                          <p className="font-medium">{dispatch.challanNumber}</p>
                          <p className="text-xs text-muted">
                            {dispatch.wheatType === "LOCAL" ? "Local" : "Imported"} ·{" "}
                            {dispatch.destinationPlace}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-medium">{formatKg(dispatch.releasedKg)}</p>
                          <p className="text-xs text-muted">
                            {formatKarachiDateTime(dispatch.createdAt)}
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </Card>

              <Card>
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-semibold">Recent Stock In</h3>
                    <p className="text-sm text-muted">Receipts recorded for this warehouse.</p>
                  </div>
                  <ButtonLink href="/stock-in" variant="secondary">
                    View all
                  </ButtonLink>
                </div>
                {recentStockIns.length === 0 ? (
                  <p className="text-sm text-muted">No Stock In records yet.</p>
                ) : (
                  <div className="space-y-3">
                    {recentStockIns.map((stockIn) => (
                      <Link
                        key={stockIn.id}
                        href={`/stock-in/${stockIn.id}`}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-line surface-row px-4 py-3 hover:bg-mint/70"
                      >
                        <div>
                          <p className="font-medium">{stockIn.sourceReference}</p>
                          <p className="text-xs text-muted">
                            {stockIn.wheatType === "LOCAL" ? "Local" : "Imported"} ·{" "}
                            {formatKarachiDate(stockIn.stockInDate)}
                          </p>
                        </div>
                        <p className="text-sm font-medium">{formatKg(stockIn.totalKg)}</p>
                      </Link>
                    ))}
                  </div>
                )}
              </Card>
            </div>

            <Card>
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold">Recent recovery</h3>
                  <p className="text-sm text-muted">Wheat recovered into this warehouse.</p>
                </div>
                <ButtonLink href="/recovery" variant="secondary">
                  View all
                </ButtonLink>
              </div>
              {recentRecoveries.length === 0 ? (
                <p className="text-sm text-muted">No recovery records yet.</p>
              ) : (
                <div className="space-y-3">
                  {recentRecoveries.map((recovery) => (
                    <Link
                      key={recovery.id}
                      href={`/recovery/${recovery.id}`}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-line surface-row px-4 py-3 hover:bg-mint/70"
                    >
                      <div>
                        <p className="font-medium">{recovery.recoveryNumber}</p>
                        <p className="text-xs text-muted">
                          {recovery.wheatType === "LOCAL" ? "Local" : "Imported"} ·{" "}
                          {recovery.reviewedAt ? "Reviewed" : "Waiting for Super Admin"}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-medium">
                          {formatKg(recovery.goodKg.add(recovery.damagedKg))}
                        </p>
                        <p className="text-xs text-muted">
                          {formatKarachiDateTime(recovery.createdAt)}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </Card>
          </div>
        ) : null}
      </AppShell>
    );
  }

  const superStats =
    stats?.scope === "super"
      ? stats
      : {
          warehouses: 0,
          assigned: 0,
          unassigned: 0,
          admins: 0,
          inactiveAdmins: 0,
          pendingSetup: 0,
          stockIns: 0,
          dispatches: 0,
          pendingComplaints: 0,
          newRecoveries: 0,
          stock: {
            localKg: 0,
            importedKg: 0,
            damagedKg: 0,
            totalKg: 0,
          },
          warehouseRows: [],
          recentDispatches: [],
          recentComplaints: [],
          recentRecoveries: [],
        };

  return (
    <AppShell user={user} title="Overview">
      <HeroBanner
        eyebrow="Super Admin"
        title="Admin overview"
        description="Live warehouse, stock, dispatch, and complaint figures from the current records."
      >
        <CreateWarehouseButton variant="light" />
        <ButtonLink href="/recovery" variant="light">
          Recovery
        </ButtonLink>
        <ButtonLink href="/users" variant="light">
          Assign admin
        </ButtonLink>
      </HeroBanner>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Warehouses" value={String(superStats.warehouses)} hint={`${superStats.pendingSetup} setup pending`} tone="deep" />
        <StatCard
          label="Active admins"
          value={String(superStats.assigned)}
          hint={`${superStats.unassigned} warehouse${superStats.unassigned === 1 ? "" : "s"} unassigned`}
          tone="green"
        />
        <StatCard label="Stock In records" value={String(superStats.stockIns)} tone="teal" />
        <StatCard
          label="Stock Out records"
          value={String(superStats.dispatches)}
          hint={`${superStats.pendingComplaints} pending ${superStats.pendingComplaints === 1 ? "complaint" : "complaints"}`}
          tone="amber"
        />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Local good stock" value={formatKgAsMt(superStats.stock.localKg)} tone="green" />
        <StatCard label="Imported good stock" value={formatKgAsMt(superStats.stock.importedKg)} tone="teal" />
        <StatCard label="Damaged stock" value={formatKgAsMt(superStats.stock.damagedKg)} tone="amber" />
        <StatCard label="Total on hand" value={formatKgAsMt(superStats.stock.totalKg)} tone="deep" />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <Card>
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold">Warehouse stock</h3>
              <p className="text-sm text-muted">Current on-hand quantity for each warehouse.</p>
            </div>
            <ButtonLink href="/warehouses" variant="secondary">
              View all
            </ButtonLink>
          </div>
          {superStats.warehouseRows.length === 0 ? (
            <p className="text-sm text-muted">No warehouses yet.</p>
          ) : (
            <div className="space-y-3">
              {superStats.warehouseRows.map((warehouse) => (
                <Link
                  key={warehouse.id}
                  href={`/warehouses/${warehouse.id}`}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-line surface-row px-4 py-3 hover:bg-mint/70"
                >
                  <div>
                    <p className="font-medium">{warehouse.name}</p>
                    <p className="text-xs text-muted">
                      {warehouse.code} · {warehouse.district}
                      {warehouse.users[0] ? ` · ${warehouse.users[0].name}` : " · Unassigned"}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-medium">{formatKgAsMt(warehouse.stockKg)}</p>
                    <StatusBadge tone={warehouse.setupCompletedAt ? "ok" : "warn"}>
                      {warehouse.setupCompletedAt ? "Ready" : "Setup pending"}
                    </StatusBadge>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <h3 className="text-lg font-semibold">Needs attention</h3>
          <p className="mt-1 text-sm text-muted">
            These counts come from the live warehouse and complaint records.
          </p>
          <div className="mt-5 space-y-3">
            <Link href="/warehouses" className="block rounded-2xl attention-row px-4 py-3 text-sm font-medium">
              {`${superStats.unassigned} ${superStats.unassigned === 1 ? "warehouse" : "warehouses"} waiting for an admin`}
            </Link>
            <Link href="/warehouses" className="block rounded-2xl attention-row px-4 py-3 text-sm font-medium">
              {`${superStats.pendingSetup} ${superStats.pendingSetup === 1 ? "warehouse" : "warehouses"} waiting for setup`}
            </Link>
            <Link href="/recovery" className="block rounded-2xl attention-row-warn px-4 py-3 text-sm font-medium">
              {`${superStats.newRecoveries} new ${superStats.newRecoveries === 1 ? "recovery" : "recoveries"} waiting for review`}
            </Link>
            <Link href="/complaints" className="block rounded-2xl attention-row-warn px-4 py-3 text-sm font-medium">
              {`${superStats.pendingComplaints} pending ${superStats.pendingComplaints === 1 ? "complaint" : "complaints"}`}
            </Link>
            <Link href="/users" className="block rounded-2xl attention-row px-4 py-3 text-sm font-medium">
              {`${superStats.inactiveAdmins} inactive admin ${superStats.inactiveAdmins === 1 ? "account" : "accounts"}`}
            </Link>
          </div>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card>
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 className="text-lg font-semibold">Recent Stock Out</h3>
            <ButtonLink href="/stock-out" variant="secondary">
              View all
            </ButtonLink>
          </div>
          {superStats.recentDispatches.length === 0 ? (
            <p className="text-sm text-muted">No Stock Out records yet.</p>
          ) : (
            <div className="space-y-3">
              {superStats.recentDispatches.map((dispatch) => (
                <Link
                  key={dispatch.id}
                  href={`/stock-out/${dispatch.id}`}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-line surface-row px-4 py-3 hover:bg-mint/70"
                >
                  <div>
                    <p className="font-medium">{dispatch.challanNumber}</p>
                    <p className="text-xs text-muted">
                      {dispatch.warehouse.code} · {dispatch.wheatType === "LOCAL" ? "Local" : "Imported"}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-medium">{formatKg(dispatch.releasedKg)}</p>
                    <p className="text-xs text-muted">{formatKarachiDateTime(dispatch.createdAt)}</p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 className="text-lg font-semibold">Recent complaints</h3>
            <ButtonLink href="/complaints" variant="secondary">
              View all
            </ButtonLink>
          </div>
          {superStats.recentComplaints.length === 0 ? (
            <p className="text-sm text-muted">No complaints yet.</p>
          ) : (
            <div className="space-y-3">
              {superStats.recentComplaints.map((complaint) => (
                <Link
                  key={complaint.id}
                  href={`/complaints/${complaint.id}`}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-line surface-row px-4 py-3 hover:bg-mint/70"
                >
                  <div>
                    <p className="font-medium">
                      {complaint.targetType === "DISPATCH"
                        ? "Stock Out"
                        : complaint.targetType === "RECOVERY"
                          ? "Recovery"
                          : "Warehouse setup"}
                    </p>
                    <p className="text-xs text-muted">
                      {complaint.warehouse.code} · {complaint.raisedBy.name}
                    </p>
                  </div>
                  <StatusBadge
                    tone={
                      complaint.status === "PENDING"
                        ? "warn"
                        : complaint.status === "RESOLVED"
                          ? "ok"
                          : "muted"
                    }
                  >
                    {complaint.status}
                  </StatusBadge>
                </Link>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card className="mt-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold">Recovery queue</h3>
            <p className="text-sm text-muted">New recoveries stay at the top until reviewed.</p>
          </div>
          <ButtonLink href="/recovery" variant="secondary">
            Open Recovery
          </ButtonLink>
        </div>
        {superStats.recentRecoveries.length === 0 ? (
          <p className="text-sm text-muted">No recovery records yet.</p>
        ) : (
          <div className="space-y-3">
            {superStats.recentRecoveries.map((recovery) => (
              <Link
                key={recovery.id}
                href={`/recovery/${recovery.id}`}
                className={`flex items-center justify-between gap-3 rounded-2xl border border-line px-4 py-3 hover:bg-mint/70 ${
                  recovery.reviewedAt ? "surface-row" : "attention-row-warn"
                }`}
              >
                <div>
                  <p className="font-medium">{recovery.recoveryNumber}</p>
                  <p className="text-xs text-muted">
                    {recovery.warehouse.code} · {recovery.createdBy.name} ·{" "}
                    {recovery.wheatType === "LOCAL" ? "Local" : "Imported"}
                  </p>
                </div>
                <div className="text-right">
                  <StatusBadge tone={recovery.reviewedAt ? "ok" : "warn"}>
                    {recovery.reviewedAt ? "Reviewed" : "New"}
                  </StatusBadge>
                  <p className="mt-1 text-xs text-muted">
                    {formatKarachiDateTime(recovery.createdAt)}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </Card>
    </AppShell>
  );
}
