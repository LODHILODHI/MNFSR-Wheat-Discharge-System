import { notFound } from "next/navigation";
import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { ButtonLink, Card, PageHeader, StatusBadge } from "@/components/ui";
import { requireAppUser } from "@/lib/dal";
import { formatKarachiDate, formatKarachiDateTime } from "@/lib/datetime";
import { decimalString, formatKg } from "@/lib/decimal";
import { getStockInForUser } from "@/lib/queries";

export const instant = false;

export default async function StockInDetailPage(
  props: PageProps<"/stock-in/[id]">,
) {
  await io();
  const user = await requireAppUser();
  const { id } = await props.params;
  const stockIn = await getStockInForUser(user, id);

  if (!stockIn) {
    notFound();
  }

  return (
    <AppShell user={user} title="Stock In detail">
      <PageHeader
        eyebrow={stockIn.warehouse.code}
        title={stockIn.sourceReference}
        description={`${stockIn.warehouse.name}`}
        actions={
          <ButtonLink href="/stock-in" variant="secondary">
            Back to Stock In
          </ButtonLink>
        }
      />

      <Card>
        <div className="mb-5 flex items-center justify-between gap-3">
          <h3 className="text-lg font-semibold">Receipt summary</h3>
          <StatusBadge tone={stockIn.status === "ACTIVE" ? "ok" : "muted"}>
            {stockIn.status}
          </StatusBadge>
        </div>
        <dl className="grid gap-4 md:grid-cols-2">
          <Item label="Wheat type" value={stockIn.wheatType === "LOCAL" ? "Local" : "Imported"} />
          <Item label="Date" value={formatKarachiDate(stockIn.stockInDate)} />
          <Item label="Total bags" value={String(stockIn.totalBags)} />
          <Item label="Total quantity" value={formatKg(stockIn.totalKg)} />
          <Item label="Recorded by" value={stockIn.createdBy.name} />
          <Item label="Saved at" value={formatKarachiDateTime(stockIn.createdAt)} />
          <Item label="Remarks" value={stockIn.remarks || "—"} />
        </dl>
      </Card>

      <div className="table-wrap mt-6 overflow-x-auto">
        <div className="border-b border-line px-5 py-4">
          <h3 className="font-semibold">Bag lines</h3>
        </div>
        <table className="data-table">
          <thead>
            <tr>
              <th>Bag weight</th>
              <th>Bags</th>
              <th>Quantity</th>
            </tr>
          </thead>
          <tbody>
            {stockIn.lines.map((line) => (
              <tr key={line.id}>
                <td>{decimalString(line.bagWeightKg)} kg</td>
                <td>{line.numberOfBags}</td>
                <td>{formatKg(line.totalKg)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Card className="mt-6">
        <h3 className="font-semibold">Documents</h3>
        {stockIn.attachments.length === 0 ? (
          <p className="mt-2 text-sm text-muted">No documents uploaded.</p>
        ) : (
          <ul className="mt-3 space-y-2 text-sm">
            {stockIn.attachments.map((file) => (
              <li key={file.id}>
                <a
                  href={`/api/files/${file.id}`}
                  className="font-medium text-brand"
                  target="_blank"
                  rel="noreferrer"
                >
                  {file.originalName}
                </a>
              </li>
            ))}
          </ul>
        )}
      </Card>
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
