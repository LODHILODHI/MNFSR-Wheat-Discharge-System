import Link from "next/link";
import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { ButtonLink, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { requireAppUser } from "@/lib/dal";
import { formatKarachiDateTime } from "@/lib/datetime";
import { formatStoredQuantity } from "@/lib/quantity-entry";
import { passcoZoneName } from "@/lib/passco-calc";
import { listDispatchesForUser } from "@/lib/queries";
import { receiptStatus } from "@/lib/receipt-status";
import { formatKg } from "@/lib/decimal";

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
        description="Each Stock Out releases GOOD wheat for one destination and one wheat type, split across the vehicles that carry it."
        actions={<ButtonLink href="/stock-out/new">New Stock Out</ButtonLink>}
      />

      <div className="table-wrap overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>Challan</th>
              <th>Warehouse</th>
              <th>Type</th>
              <th>Sent</th>
              <th>Received</th>
              <th>Vehicles</th>
              <th>Destination</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {dispatches.length === 0 ? (
              <tr>
                <td colSpan={8}>
                  <EmptyState>No Stock Out records yet.</EmptyState>
                </td>
              </tr>
            ) : (
              dispatches.map((dispatch) => {
                const status = receiptStatus(dispatch);
                return (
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
                  <td>{dispatch.receipt ? formatKg(dispatch.receipt.receivedKg) : "—"}</td>
                  <td>{dispatch._count.vehicles || 1}</td>
                  <td>{dispatch.destinationPlace || "—"}</td>
                  <td>
                    <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
                  </td>
                </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
