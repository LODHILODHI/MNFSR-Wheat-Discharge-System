import { notFound } from "next/navigation";
import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { RecordDeleteForm } from "@/components/record-delete-form";
import { ButtonLink, Card, PageHeader, StatusBadge } from "@/components/ui";
import { requireAppUser } from "@/lib/dal";
import { formatKarachiDate, formatKarachiDateTime } from "@/lib/datetime";
import { shownDate, shownJoin, shownText } from "@/lib/display-text";
import { formatKg } from "@/lib/decimal";
import { formatStoredQuantity } from "@/lib/quantity-entry";
import { getDispatchForUser } from "@/lib/queries";
import { receiptStatus } from "@/lib/receipt-status";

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

  const legacyPhotos = dispatch.attachments.filter((file) => file.entityType === "DISPATCH");
  const status = receiptStatus(dispatch);
  const receiptByVehicle = new Map(
    dispatch.receipt?.vehicles.map((line) => [line.dispatchVehicleId, line]) ?? [],
  );

  return (
    <AppShell user={user} title={dispatch.challanNumber}>
      <PageHeader
        eyebrow={dispatch.warehouse.code}
        title={dispatch.challanNumber}
        description={`${dispatch.warehouse.name} · ${formatKarachiDate(dispatch.dispatchDate)}`}
        actions={
          <>
            <ButtonLink href="/stock-out" variant="secondary">
              Back to Stock Out
            </ButtonLink>
            <ButtonLink href={`/stock-out/${dispatch.id}/gate-pass`}>
              Gate pass
            </ButtonLink>
            {user.role === "SUPER_ADMIN" ? (
              <>
                <ButtonLink href={`/stock-out/${dispatch.id}/edit`}>Edit</ButtonLink>
                <RecordDeleteForm kind="dispatch" recordId={dispatch.id} />
              </>
            ) : null}
          </>
        }
      />

      <Card>
        <div className="mb-5 flex items-center justify-between gap-3">
          <h3 className="text-lg font-semibold">Dispatch summary</h3>
          <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
        </div>
        <dl className="grid gap-4 md:grid-cols-2">
          <Item label="Stock Out date" value={formatKarachiDate(dispatch.dispatchDate)} />
          <Item label="Wheat type" value={dispatch.wheatType === "LOCAL" ? "Local" : "Imported"} />
          <Item
            label="Released"
            value={formatStoredQuantity({
              unit: dispatch.releasedUnit,
              kg: dispatch.releasedKg,
              bagWeightKg: dispatch.releasedBagWeightKg,
              bags: dispatch.releasedBags,
            })}
          />
          <Item label="Vehicles" value={String(dispatch.vehicles.length || 1)} />
          <Item
            label="Destination"
            value={shownJoin([dispatch.destinationPlace, dispatch.destinationDistrict], ", ")}
          />
          <Item label="Receiver" value={shownJoin([dispatch.receiverName, dispatch.receiverPhone])} />
          <Item label="Recorded by" value={dispatch.createdBy.name} />
          <Item
            label="Received"
            value={dispatch.receipt ? formatKg(dispatch.receipt.receivedKg) : "Waiting for province receipt"}
          />
          <Item
            label="Damaged on arrival"
            value={dispatch.receipt ? formatKg(dispatch.receipt.damagedKg) : "—"}
          />
        </dl>
      </Card>

      <div className="mt-6 space-y-4">
        {(dispatch.vehicles.length > 0
          ? dispatch.vehicles
          : [
              {
                id: dispatch.id,
                sortOrder: 1,
                quantityKg: dispatch.releasedKg,
                quantityUnit: dispatch.releasedUnit,
                bagWeightKg: dispatch.releasedBagWeightKg,
                bags: dispatch.releasedBags,
                vehicleRegistration: dispatch.vehicleRegistration,
                vehicleType: dispatch.vehicleType,
                transporter: dispatch.transporter,
                driverName: dispatch.driverName,
                driverCnic: dispatch.driverCnic,
                driverPhone: dispatch.driverPhone,
                licenceNumber: dispatch.licenceNumber,
                licenceExpiry: dispatch.licenceExpiry,
                attachments: legacyPhotos,
              },
            ]
        ).map((vehicle) => {
          const line = receiptByVehicle.get(vehicle.id);
          return (
          <Card key={vehicle.id}>
            <h3 className="text-lg font-semibold">Vehicle {vehicle.sortOrder}</h3>
            <dl className="mt-4 grid gap-4 md:grid-cols-2">
              <Item
                label="Sent"
                value={formatStoredQuantity({
                  unit: vehicle.quantityUnit,
                  kg: vehicle.quantityKg,
                  bagWeightKg: vehicle.bagWeightKg,
                  bags: vehicle.bags,
                })}
              />
              <Item
                label="Received"
                value={
                  line
                    ? formatStoredQuantity({
                        unit: line.receivedUnit,
                        kg: line.receivedKg,
                        bagWeightKg: line.receivedBagWeightKg,
                        bags: line.receivedBags,
                      })
                    : "Waiting for province receipt"
                }
              />
              {line ? (
                <>
                  <Item
                    label="Damaged"
                    value={formatStoredQuantity({
                      unit: line.damagedUnit,
                      kg: line.damagedKg,
                      bagWeightKg: line.damagedBagWeightKg,
                      bags: line.damagedBags,
                    })}
                  />
                  <Item label="Receipt reason" value={shownText(line.reason)} />
                </>
              ) : null}
              <Item label="Vehicle" value={shownJoin([vehicle.vehicleRegistration, vehicle.vehicleType])} />
              <Item label="Transporter" value={shownText(vehicle.transporter)} />
              <Item label="Driver" value={shownJoin([vehicle.driverName, vehicle.driverCnic])} />
              <Item label="Driver phone" value={shownText(vehicle.driverPhone)} />
              <Item
                label="Licence"
                value={shownJoin([
                  vehicle.licenceNumber,
                  vehicle.licenceExpiry ? shownDate(vehicle.licenceExpiry) : "",
                ])}
              />
            </dl>
            <ul className="mt-4 grid gap-2 text-sm md:grid-cols-2">
              {(vehicle.attachments.length > 0 ? vehicle.attachments : legacyPhotos).map((file) => (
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
          );
        })}
      </div>

      {dispatch.receipt ? (
        <Card className="mt-6">
          <h3 className="text-lg font-semibold">Province receipt</h3>
          <dl className="mt-4 grid gap-4 md:grid-cols-2">
            <Item label="Received by" value={dispatch.receipt.receivedBy.name} />
            <Item label="Received at" value={formatKarachiDateTime(dispatch.receipt.receivedAt)} />
            <Item label="Sent" value={formatKg(dispatch.receipt.sentKg)} />
            <Item label="Received" value={formatKg(dispatch.receipt.receivedKg)} />
            <Item label="Damaged" value={formatKg(dispatch.receipt.damagedKg)} />
            <Item label="Remarks" value={shownText(dispatch.receipt.remarks)} />
          </dl>
        </Card>
      ) : null}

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
