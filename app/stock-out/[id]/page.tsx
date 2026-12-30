import { notFound } from "next/navigation";
import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { ButtonLink, Card, PageHeader, StatusBadge } from "@/components/ui";
import { requireAppUser } from "@/lib/dal";
import { formatKarachiDate, formatKarachiDateTime } from "@/lib/datetime";
import { formatKg } from "@/lib/decimal";
import { formatStoredQuantity } from "@/lib/quantity-entry";
import { getDispatchForUser } from "@/lib/queries";

export const instant = false;

export default async function StockOutDetailPage(
  props: PageProps<"/stock-out/[id]">,
) {
  await io();
  const user = await requireAppUser();
  const { id } = await props.params;
  const dispatch = await getDispatchForUser(user, id);

  if (!dispatch) {
    notFound();
  }

  return (
    <AppShell user={user} title={dispatch.challanNumber}>
      <PageHeader
        eyebrow={dispatch.warehouse.code}
        title={dispatch.challanNumber}
        description={`${dispatch.warehouse.name} · ${formatKarachiDateTime(dispatch.createdAt)}`}
        actions={
          <>
            <ButtonLink href="/stock-out" variant="secondary">
              Back to Stock Out
            </ButtonLink>
            <ButtonLink href={`/stock-out/${dispatch.id}/gate-pass`}>
              Gate pass
            </ButtonLink>
          </>
        }
      />

      <Card>
        <div className="mb-5 flex items-center justify-between gap-3">
          <h3 className="text-lg font-semibold">Dispatch summary</h3>
          <StatusBadge tone={dispatch.status === "ACTIVE" ? "ok" : "muted"}>
            {dispatch.status}
          </StatusBadge>
        </div>
        <dl className="grid gap-4 md:grid-cols-2">
          <Item label="Wheat type" value={dispatch.wheatType === "LOCAL" ? "Local" : "Imported"} />
          <Item
            label="Requested"
            value={formatStoredQuantity({
              unit: dispatch.requestedUnit,
              kg: dispatch.requestedKg,
              bagWeightKg: dispatch.requestedBagWeightKg,
              bags: dispatch.requestedBags,
            })}
          />
          <Item
            label="Released"
            value={formatStoredQuantity({
              unit: dispatch.releasedUnit,
              kg: dispatch.releasedKg,
              bagWeightKg: dispatch.releasedBagWeightKg,
              bags: dispatch.releasedBags,
            })}
          />
          <Item label="Difference" value={formatKg(dispatch.differenceKg)} />
          <Item label="Destination" value={`${dispatch.destinationPlace}, ${dispatch.destinationDistrict}`} />
          <Item label="Receiver" value={`${dispatch.receiverName} · ${dispatch.receiverPhone}`} />
          <Item label="Vehicle" value={`${dispatch.vehicleRegistration} · ${dispatch.vehicleType}`} />
          <Item label="Driver" value={`${dispatch.driverName} · ${dispatch.driverCnic}`} />
          <Item label="Licence expiry" value={formatKarachiDate(dispatch.licenceExpiry)} />
          <Item label="Recorded by" value={dispatch.createdBy.name} />
        </dl>
      </Card>

      <div className="table-wrap mt-6 overflow-x-auto">
        <div className="border-b border-line px-5 py-4">
          <h3 className="font-semibold">Released quantity</h3>
        </div>
        <table className="data-table">
          <thead>
            <tr>
              <th>Quantity</th>
            </tr>
          </thead>
          <tbody>
            {dispatch.lines.map((line) => (
              <tr key={line.id}>
                <td>{formatKg(line.totalKg)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Card className="mt-6">
        <h3 className="font-semibold">Photos</h3>
        <ul className="mt-3 grid gap-2 text-sm md:grid-cols-2">
          {dispatch.attachments.map((file) => (
            <li key={file.id}>
              <a
                href={`/api/files/${file.id}`}
                className="font-medium text-brand"
                target="_blank"
                rel="noreferrer"
              >
                {file.kind.replaceAll("_", " ")} · {file.originalName}
              </a>
            </li>
          ))}
        </ul>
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
