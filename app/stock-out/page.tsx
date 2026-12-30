import Link from "next/link";
import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { ButtonLink, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { requireAppUser } from "@/lib/dal";
import { formatKarachiDateTime } from "@/lib/datetime";
import { formatStoredQuantity } from "@/lib/quantity-entry";
import { passcoZoneName } from "@/lib/passco-calc";
import { listDispatchesForUser } from "@/lib/queries";

export const instant = false;

export default async function StockOutListPage() {
  await io();
  const user = await requireAppUser();
  const dispatches = await listDispatchesForUser(user);

  return (
    <AppShell user={user} title="Stock Out">
      <PageHeader
        eyebrow="Dispatch"
        title="Stock Out"
        description="Each Stock Out releases GOOD wheat for one truck and one wheat type."
        actions={<ButtonLink href="/stock-out/new">New Stock Out</ButtonLink>}
      />

      <div className="table-wrap overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>Challan</th>
              <th>Warehouse</th>
              <th>Type</th>
              <th>Released</th>
              <th>Destination</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {dispatches.length === 0 ? (
              <tr>
                <td colSpan={6}>
                  <EmptyState>No Stock Out records yet.</EmptyState>
                </td>
              </tr>
            ) : (
              dispatches.map((dispatch) => (
                <tr key={dispatch.id}>
                  <td>
                    <Link href={`/stock-out/${dispatch.id}`} className="font-medium text-brand">
                      {dispatch.challanNumber}
                    </Link>
                    <span className="mt-1 block text-xs text-muted">
                      {formatKarachiDateTime(dispatch.createdAt)}
                    </span>
                  </td>
                  <td>
                    {dispatch.warehouse.code} · {passcoZoneName(dispatch.warehouse)}
                  </td>
                  <td>{dispatch.wheatType === "LOCAL" ? "Local" : "Imported"}</td>
                  <td>
                    {formatStoredQuantity({
                      unit: dispatch.releasedUnit,
                      kg: dispatch.releasedKg,
                      bagWeightKg: dispatch.releasedBagWeightKg,
                      bags: dispatch.releasedBags,
                    })}
                  </td>
                  <td>{dispatch.destinationPlace}</td>
                  <td>
                    <StatusBadge tone={dispatch.status === "ACTIVE" ? "ok" : "muted"}>
                      {dispatch.status}
                    </StatusBadge>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
