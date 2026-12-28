import Link from "next/link";
import { notFound } from "next/navigation";
import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { WarehouseForm } from "@/components/warehouse-form";
import {
  SetupCallout,
  StockBalanceTable,
  StockLedgerTable,
  StockSummaryCards,
} from "@/components/stock-panels";
import { ButtonLink, Card, PageHeader, StatusBadge } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/dal";
import { getWarehouseForUser, getWarehouseStockOverview } from "@/lib/queries";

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
  const overview = await getWarehouseStockOverview(warehouse.id);

  return (
    <AppShell user={user} title={warehouse.code}>
      <PageHeader
        eyebrow={warehouse.code}
        title={warehouse.name}
        description={`${warehouse.district}, ${warehouse.province}`}
        actions={
          <>
            <ButtonLink href="/warehouses" variant="secondary">
              Back to warehouses
            </ButtonLink>
            <ButtonLink href="/users" variant="secondary">
              Manage admins
            </ButtonLink>
          </>
        }
      />

      {!warehouse.setupCompletedAt ? (
        <div className="mb-6">
          <SetupCallout
            href={`/warehouses/${warehouse.id}/setup`}
            warehouseName={warehouse.name}
          />
        </div>
      ) : (
        <div className="mb-6 space-y-6">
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

      <div className="grid gap-6 xl:grid-cols-[1.3fr_0.7fr]">
        <Card>
          <h3 className="mb-4 text-lg font-semibold">Warehouse details</h3>
          <WarehouseForm
            warehouse={{
              id: warehouse.id,
              name: warehouse.name,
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
    </AppShell>
  );
}
