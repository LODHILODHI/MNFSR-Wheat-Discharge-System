import Link from "next/link";
import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { ButtonLink, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { requireAppUser } from "@/lib/dal";
import { formatKarachiDate } from "@/lib/datetime";
import { formatKg } from "@/lib/decimal";
import { listStockInsForUser } from "@/lib/queries";

export const instant = false;

export default async function StockInListPage() {
  await io();
  const user = await requireAppUser();
  const stockIns = await listStockInsForUser(user);

  return (
    <AppShell user={user} title="Stock In">
      <PageHeader
        eyebrow="Receipts"
        title="Stock In"
        description="Super Admin records new season or shipment receipts. Each entry adds GOOD stock."
        actions={
          user.role === "SUPER_ADMIN" ? (
            <ButtonLink href="/stock-in/new">New Stock In</ButtonLink>
          ) : null
        }
      />

      <div className="table-wrap overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Warehouse</th>
              <th>Type</th>
              <th>Reference</th>
              <th>Quantity</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {stockIns.length === 0 ? (
              <tr>
                <td colSpan={6}>
                  <EmptyState>No Stock In records yet.</EmptyState>
                </td>
              </tr>
            ) : (
              stockIns.map((stockIn) => (
                <tr key={stockIn.id}>
                  <td>
                    <Link href={`/stock-in/${stockIn.id}`} className="font-medium text-brand">
                      {formatKarachiDate(stockIn.stockInDate)}
                    </Link>
                  </td>
                  <td>
                    <span className="font-medium">{stockIn.warehouse.code}</span>
                    <span className="block text-xs text-muted">{stockIn.warehouse.name}</span>
                  </td>
                  <td>{stockIn.wheatType === "LOCAL" ? "Local" : "Imported"}</td>
                  <td>{stockIn.sourceReference}</td>
                  <td>
                    {stockIn.totalBags} bags · {formatKg(stockIn.totalKg)}
                  </td>
                  <td>
                    <StatusBadge tone={stockIn.status === "ACTIVE" ? "ok" : "muted"}>
                      {stockIn.status}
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
