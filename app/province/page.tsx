import Link from "next/link";
import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { requireProvinceUser } from "@/lib/dal";
import { formatKarachiDateTime } from "@/lib/datetime";
import { formatKg } from "@/lib/decimal";
import { passcoZoneName } from "@/lib/passco-calc";
import { listProvinceDispatches } from "@/lib/queries";
import { receiptStatus } from "@/lib/receipt-status";

export const instant = false;

export default async function ProvinceReceiptsPage() {
  await io();
  const user = await requireProvinceUser();
  const dispatches = await listProvinceDispatches(user);
  const inTransit = dispatches.filter((dispatch) => !dispatch.receipt);
  const received = dispatches.filter((dispatch) => dispatch.receipt);

  return (
    <AppShell user={user} title="Receipts">
      <PageHeader
        eyebrow={user.province ?? "Province"}
        title="Incoming wheat"
        description="See Stock Out records sent to this province. While a load is on the way it stays In transit. After arrival, record how much came from each vehicle."
      />

      <ReceiptTable
        title="In transit"
        empty="No Stock Out is currently on the way to this province."
        rows={inTransit}
      />
      <div className="mt-6">
        <ReceiptTable
          title="Received"
          empty="No receipts have been recorded for this province yet."
          rows={received}
        />
      </div>
    </AppShell>
  );
}

function ReceiptTable({
  title,
  empty,
  rows,
}: {
  title: string;
  empty: string;
  rows: Awaited<ReturnType<typeof listProvinceDispatches>>;
}) {
  return (
    <div className="table-wrap overflow-x-auto">
      <div className="border-b border-line px-5 py-4">
        <h3 className="font-semibold">{title}</h3>
      </div>
      <table className="data-table">
        <thead>
          <tr>
            <th>Challan</th>
            <th>Warehouse</th>
            <th>Type</th>
            <th>Sent</th>
            <th>Received</th>
            <th>Vehicles</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={7}>
                <EmptyState>{empty}</EmptyState>
              </td>
            </tr>
          ) : (
            rows.map((dispatch) => {
              const status = receiptStatus(dispatch);
              return (
                <tr key={dispatch.id}>
                  <td>
                    <Link href={`/province/${dispatch.id}`} className="font-medium text-brand">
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
                  <td>{formatKg(dispatch.releasedKg)}</td>
                  <td>{dispatch.receipt ? formatKg(dispatch.receipt.receivedKg) : "—"}</td>
                  <td>{dispatch._count.vehicles || 1}</td>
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
  );
}
