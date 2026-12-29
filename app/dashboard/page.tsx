import Link from "next/link";
import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { CreateWarehouseButton } from "@/components/create-warehouse-button";
import { SetupCallout, StockSummaryCards } from "@/components/stock-panels";
import { ButtonLink, Card, HeroBanner, StatCard, StatusBadge } from "@/components/ui";
import { requireAppUser } from "@/lib/dal";
import { formatKarachiDate, formatKarachiDateTime } from "@/lib/datetime";
import { formatKg, formatKgAsMt } from "@/lib/decimal";
import { currentFiguresFromPassco, remainingCapacityKg } from "@/lib/passco-display";
import { getDashboardStats, getLatestPasscoReport } from "@/lib/queries";

export const instant = false;

export default async function DashboardPage() {
  await io();
  const user = await requireAppUser();
  const stats = await getDashboardStats(user);
  const latestPassco = user.role === "ADMIN" ? await getLatestPasscoReport() : null;

  if (user.role === "ADMIN") {
    const adminStats = stats?.scope === "admin" ? stats : null;
    const warehouse = adminStats?.warehouse ?? null;
    const overview = adminStats?.overview ?? null;
    const latestZone = latestPassco?.zones.find((zone) => zone.warehouseId === warehouse?.id);
    const displayStock = overview
      ? currentFiguresFromPassco(latestZone, overview.totals)
      : null;
    const displayRemainingKg =
      warehouse && displayStock
        ? remainingCapacityKg(warehouse.capacityMt, displayStock.totalKg)
        : null;
    const recentDispatches = adminStats?.recentDispatches ?? [];
    const recentStockIns = adminStats?.recentStockIns ?? [];
    const pendingComplaints = adminStats?.pendingComplaints ?? 0;
    const dispatchCount = adminStats?.dispatchCount ?? 0;
    const recoveryCount = adminStats?.recoveryCount ?? 0;
    const recentRecoveries = adminStats?.recentRecoveries ?? [];

    return (
      <AppShell user={user} title="Overview" wide>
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
          <Card className="mt-4" compact>
            <p className="text-sm text-muted">
              This admin account is not assigned to a warehouse.
            </p>
          </Card>
        ) : !warehouse.setupCompletedAt ? (
          <div className="mt-4">
            <SetupCallout href="/warehouse/setup" warehouseName={warehouse.name} />
          </div>
        ) : overview && displayStock ? (
          <div className="mt-4 space-y-4">
            <StockSummaryCards
              capacityMt={warehouse.capacityMt}
              localKg={displayStock.localKg}
              importedKg={displayStock.importedKg}
              damagedKg={displayStock.damagedKg}
              totalKg={displayStock.totalKg}
              remainingKg={displayRemainingKg}
            />

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard compact label="Stock Out records" value={String(dispatchCount)} tone="deep" />
              <StatCard compact label="Recovery records" value={String(recoveryCount)} tone="green" />
              <StatCard compact label="Pending complaints" value={String(pendingComplaints)} tone="amber" />
              <StatCard
                compact
                label="Good stock on hand"
                value={formatKgAsMt(displayStock.localKg.add(displayStock.importedKg))}
                tone="teal"
              />
            </div>

            <div className="grid gap-4 xl:grid-cols-3">
              <Card compact>
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold">Recent Stock Out</h3>
                    <p className="text-sm text-muted">Latest dispatches from this warehouse.</p>
                  </div>
                  <ButtonLink href="/stock-out" variant="secondary">
                    View all
                  </ButtonLink>
                </div>
                {recentDispatches.length === 0 ? (
                  <p className="text-sm text-muted">No Stock Out records yet.</p>
                ) : (
                  <div className="space-y-2">
                    {recentDispatches.map((dispatch) => (
                      <Link
                        key={dispatch.id}
                        href={`/stock-out/${dispatch.id}`}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-line surface-row px-3 py-2.5 hover:bg-mint/70"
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

              <Card compact>
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold">Recent Stock In</h3>
                    <p className="text-sm text-muted">Receipts recorded for this warehouse.</p>
                  </div>
                  <ButtonLink href="/stock-in" variant="secondary">
                    View all
                  </ButtonLink>
                </div>
                {recentStockIns.length === 0 ? (
                  <p className="text-sm text-muted">No Stock In records yet.</p>
                ) : (
                  <div className="space-y-2">
                    {recentStockIns.map((stockIn) => (
                      <Link
                        key={stockIn.id}
                        href={`/stock-in/${stockIn.id}`}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-line surface-row px-3 py-2.5 hover:bg-mint/70"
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

              <Card compact>
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold">Recent recovery</h3>
                    <p className="text-sm text-muted">Wheat recovered into this warehouse.</p>
                  </div>
                  <ButtonLink href="/recovery" variant="secondary">
                    View all
                  </ButtonLink>
                </div>
                {recentRecoveries.length === 0 ? (
                  <p className="text-sm text-muted">No recovery records yet.</p>
                ) : (
                  <div className="space-y-2">
                    {recentRecoveries.map((recovery) => (
                      <Link
                        key={recovery.id}
                        href={`/recovery/${recovery.id}`}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-line surface-row px-3 py-2.5 hover:bg-mint/70"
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

  const attentionItems = [
    {
      href: "/warehouses",
      label: "Warehouses waiting for an admin",
      count: superStats.unassigned,
      warn: superStats.unassigned > 0,
    },
    {
      href: "/warehouses",
      label: "Warehouses waiting for setup",
      count: superStats.pendingSetup,
      warn: superStats.pendingSetup > 0,
    },
    {
      href: "/recovery",
      label: "Recoveries waiting for review",
      count: superStats.newRecoveries,
      warn: superStats.newRecoveries > 0,
    },
    {
      href: "/complaints",
      label: "Pending complaints",
      count: superStats.pendingComplaints,
      warn: superStats.pendingComplaints > 0,
    },
    {
      href: "/users",
      label: "Inactive admin accounts",
      count: superStats.inactiveAdmins,
      warn: superStats.inactiveAdmins > 0,
    },
  ];

  return (
    <AppShell user={user} title="Overview" wide>
      <HeroBanner
        eyebrow="Super Admin"
        title="Admin overview"
        description="Warehouse stock follows the latest PASSCO report. Dispatch and complaint figures stay on the live records."
      >
        <CreateWarehouseButton variant="light" />
        <ButtonLink href="/recovery" variant="light">
          Recovery
        </ButtonLink>
        <ButtonLink href="/users" variant="light">
          Assign admin
        </ButtonLink>
      </HeroBanner>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          compact
          label="Warehouses"
          value={String(superStats.warehouses)}
          hint={`${superStats.pendingSetup} setup pending`}
          tone="deep"
        />
        <StatCard
          compact
          label="Active admins"
          value={String(superStats.assigned)}
          hint={`${superStats.unassigned} warehouse${superStats.unassigned === 1 ? "" : "s"} unassigned`}
          tone="green"
        />
        <StatCard compact label="Stock In records" value={String(superStats.stockIns)} tone="teal" />
        <StatCard
          compact
          label="Stock Out records"
          value={String(superStats.dispatches)}
          hint={`${superStats.pendingComplaints} pending ${superStats.pendingComplaints === 1 ? "complaint" : "complaints"}`}
          tone="amber"
        />
        <StatCard compact label="Local good stock" value={formatKgAsMt(superStats.stock.localKg)} tone="green" />
        <StatCard compact label="Imported good stock" value={formatKgAsMt(superStats.stock.importedKg)} tone="teal" />
        <StatCard compact label="Damaged stock" value={formatKgAsMt(superStats.stock.damagedKg)} tone="amber" />
        <StatCard compact label="Total on hand" value={formatKgAsMt(superStats.stock.totalKg)} tone="deep" />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(18rem,0.7fr)]">
        <Card compact>
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold">Warehouse stock</h3>
              <p className="text-sm text-muted">Latest PASSCO closing for each warehouse.</p>
            </div>
            <ButtonLink href="/warehouses" variant="secondary">
              View all
            </ButtonLink>
          </div>
          {superStats.warehouseRows.length === 0 ? (
            <p className="text-sm text-muted">No warehouses yet.</p>
          ) : (
            <div className="grid gap-2 md:grid-cols-2">
              {superStats.warehouseRows.map((warehouse) => (
                <Link
                  key={warehouse.id}
                  href={`/warehouses/${warehouse.id}`}
                  className="warehouse-tile"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{warehouse.name}</p>
                    <p className="truncate text-xs text-muted">
                      {warehouse.code} · {warehouse.district}
                      {warehouse.users[0] ? ` · ${warehouse.users[0].name}` : " · Unassigned"}
                    </p>
                  </div>
                  <div className="warehouse-tile-stock shrink-0">
                    <p className="text-sm font-semibold tabular-nums">{formatKgAsMt(warehouse.stockKg)}</p>
                    <StatusBadge tone={warehouse.setupCompletedAt ? "ok" : "warn"}>
                      {warehouse.setupCompletedAt ? "Ready" : "Setup pending"}
                    </StatusBadge>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </Card>

        <Card compact>
          <h3 className="text-base font-semibold">Needs attention</h3>
          <p className="mt-1 text-sm text-muted">
            Live warehouse and complaint counts.
          </p>
          <div className="mt-3 space-y-2">
            {attentionItems.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className={`attention-tile ${item.warn ? "attention-row-warn" : "attention-row"}`}
              >
                <span>{item.label}</span>
                <span className="attention-count">{item.count}</span>
              </Link>
            ))}
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card compact>
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className="text-base font-semibold">Recent Stock Out</h3>
            <ButtonLink href="/stock-out" variant="secondary">
              View all
            </ButtonLink>
          </div>
          {superStats.recentDispatches.length === 0 ? (
            <p className="text-sm text-muted">No Stock Out records yet.</p>
          ) : (
            <div className="space-y-2">
              {superStats.recentDispatches.map((dispatch) => (
                <Link
                  key={dispatch.id}
                  href={`/stock-out/${dispatch.id}`}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-line surface-row px-3 py-2.5 hover:bg-mint/70"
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

        <Card compact>
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className="text-base font-semibold">Recent complaints</h3>
            <ButtonLink href="/complaints" variant="secondary">
              View all
            </ButtonLink>
          </div>
          {superStats.recentComplaints.length === 0 ? (
            <p className="text-sm text-muted">No complaints yet.</p>
          ) : (
            <div className="space-y-2">
              {superStats.recentComplaints.map((complaint) => (
                <Link
                  key={complaint.id}
                  href={`/complaints/${complaint.id}`}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-line surface-row px-3 py-2.5 hover:bg-mint/70"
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

        <Card compact>
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold">Recovery queue</h3>
              <p className="text-sm text-muted">New recoveries stay first until reviewed.</p>
            </div>
            <ButtonLink href="/recovery" variant="secondary">
              Open
            </ButtonLink>
          </div>
          {superStats.recentRecoveries.length === 0 ? (
            <p className="text-sm text-muted">No recovery records yet.</p>
          ) : (
            <div className="space-y-2">
              {superStats.recentRecoveries.map((recovery) => (
                <Link
                  key={recovery.id}
                  href={`/recovery/${recovery.id}`}
                  className={`flex items-center justify-between gap-3 rounded-2xl border border-line px-3 py-2.5 hover:bg-mint/70 ${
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
      </div>
    </AppShell>
  );
}
