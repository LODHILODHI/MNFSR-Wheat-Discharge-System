import Link from "next/link";
import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { CreateWarehouseButton } from "@/components/create-warehouse-button";
import { EmptyState, PageHeader, StatCard, StatusBadge } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/dal";
import { decimalString, kgToMt, toDecimal } from "@/lib/decimal";
import { passcoZoneName } from "@/lib/passco-calc";
import { listWarehousesForUser } from "@/lib/queries";

export const instant = false;

function currentTotals(
  balances: Array<{
    wheatType: "LOCAL" | "IMPORTED";
    condition: "GOOD" | "DAMAGED";
    quantityKg: { toString(): string };
  }>,
) {
  return balances.reduce(
    (acc, balance) => {
      const kg = toDecimal(balance.quantityKg.toString());
      acc.totalKg = acc.totalKg.add(kg);
      if (balance.condition === "DAMAGED") {
        acc.damagedKg = acc.damagedKg.add(kg);
      } else if (balance.wheatType === "LOCAL") {
        acc.localKg = acc.localKg.add(kg);
      } else {
        acc.importedKg = acc.importedKg.add(kg);
      }
      return acc;
    },
    {
      localKg: toDecimal(0),
      importedKg: toDecimal(0),
      damagedKg: toDecimal(0),
      totalKg: toDecimal(0),
    },
  );
}

export default async function WarehousesPage(
  props: PageProps<"/warehouses">,
) {
  await io();
  const user = await requireSuperAdmin();
  const searchParams = await props.searchParams;
  const warehouses = await listWarehousesForUser(user);
  const openCreate = searchParams.create === "1";
  const network = warehouses.reduce(
    (acc, warehouse) => {
      const totals = currentTotals(warehouse.stockBalances);
      acc.localKg = acc.localKg.add(totals.localKg);
      acc.importedKg = acc.importedKg.add(totals.importedKg);
      acc.damagedKg = acc.damagedKg.add(totals.damagedKg);
      acc.totalKg = acc.totalKg.add(totals.totalKg);
      return acc;
    },
    {
      localKg: toDecimal(0),
      importedKg: toDecimal(0),
      damagedKg: toDecimal(0),
      totalKg: toDecimal(0),
    },
  );

  return (
    <AppShell user={user} title="Warehouses" wide>
      <PageHeader
        eyebrow="Network"
        title="Warehouses"
        description="Open a warehouse to see stock, Stock Out, Recovery, Complaints, and warehouse details."
        actions={<CreateWarehouseButton defaultOpen={openCreate} />}
      />

      {warehouses.length === 0 ? (
        <div className="card">
          <EmptyState>No warehouses yet. Create the first warehouse to begin.</EmptyState>
        </div>
      ) : (
        <div className="space-y-5">
          <div className={`grid gap-4 ${network.damagedKg.gt(0) ? "md:grid-cols-2 xl:grid-cols-4" : "md:grid-cols-3"}`}>
            <StatCard label="Local" value={`${decimalString(kgToMt(network.localKg))} MT`} tone="green" />
            <StatCard label="Imported" value={`${decimalString(kgToMt(network.importedKg))} MT`} tone="teal" />
            <StatCard label="Closing" value={`${decimalString(kgToMt(network.localKg.add(network.importedKg).add(network.damagedKg)))} MT`} tone="deep" />
            {network.damagedKg.gt(0) ? (
              <StatCard label="Damaged" value={`${decimalString(kgToMt(network.damagedKg))} MT`} tone="amber" />
            ) : null}
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {warehouses.map((warehouse) => {
              const admin = warehouse.users[0];
              const totals = currentTotals(warehouse.stockBalances);
              return (
                <Link
                  key={warehouse.id}
                  href={`/warehouses/${warehouse.id}`}
                  className="card block p-5 transition hover:-translate-y-0.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="section-kicker">{warehouse.code}</p>
                      <h3 className="mt-1 text-lg font-semibold">{passcoZoneName(warehouse)}</h3>
                      <p className="mt-1 text-sm text-muted">
                        {warehouse.district}, {warehouse.province}
                      </p>
                    </div>
                    <StatusBadge tone={warehouse.setupCompletedAt ? "ok" : "warn"}>
                      {warehouse.setupCompletedAt ? "Setup done" : "Pending"}
                    </StatusBadge>
                  </div>
                  <div className="mt-4 grid grid-cols-3 gap-2 text-sm">
                    <div className="rounded-xl bg-mint/70 px-3 py-2">
                      <p className="text-xs text-muted">Local</p>
                      <p className="font-semibold">{decimalString(kgToMt(totals.localKg))}</p>
                    </div>
                    <div className="rounded-xl bg-mint/70 px-3 py-2">
                      <p className="text-xs text-muted">Imported</p>
                      <p className="font-semibold">{decimalString(kgToMt(totals.importedKg))}</p>
                    </div>
                    <div className="rounded-xl bg-mint/70 px-3 py-2">
                      <p className="text-xs text-muted">Total MT</p>
                      <p className="font-semibold">{decimalString(kgToMt(totals.totalKg))}</p>
                    </div>
                  </div>
                  <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-[#f8fbf9] px-4 py-3 text-sm">
                    <span className="text-muted">Admin</span>
                    {admin ? (
                      <span className="font-medium">{admin.name}</span>
                    ) : (
                      <StatusBadge tone="warn">Unassigned</StatusBadge>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </AppShell>
  );
}
