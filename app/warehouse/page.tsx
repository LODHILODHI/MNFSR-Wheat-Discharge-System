import { redirect } from "next/navigation";
import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import {
  SetupCallout,
  StockBalanceTable,
  StockLedgerTable,
  StockSummaryCards,
} from "@/components/stock-panels";
import { Card, PageHeader, StatusBadge } from "@/components/ui";
import { requireAppUser } from "@/lib/dal";
import { getWarehouseForUser, getWarehouseStockOverview } from "@/lib/queries";

export const instant = false;

export default async function MyWarehousePage() {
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

  const overview = await getWarehouseStockOverview(warehouse.id);

  return (
    <AppShell user={user} title="My warehouse">
      <PageHeader
        eyebrow={warehouse.code}
        title={warehouse.name}
        description={`${warehouse.district}, ${warehouse.province}`}
      />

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
        <div className="mt-6">
          <SetupCallout href="/warehouse/setup" warehouseName={warehouse.name} />
        </div>
      ) : (
        <div className="mt-6 space-y-6">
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
        </div>
      )}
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
