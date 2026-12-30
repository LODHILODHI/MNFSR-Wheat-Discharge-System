import { notFound } from "next/navigation";
import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { ProvinceReceiptForm } from "@/components/province-receipt-form";
import { ButtonLink, Card, PageHeader, StatusBadge } from "@/components/ui";
import { requireProvinceUser } from "@/lib/dal";
import { formatKarachiDate, formatKarachiDateTime } from "@/lib/datetime";
import { formatKg } from "@/lib/decimal";
import { shownJoin, shownText } from "@/lib/display-text";
import { passcoZoneName } from "@/lib/passco-calc";
import { formatStoredQuantity } from "@/lib/quantity-entry";
import { getProvinceDispatch } from "@/lib/queries";
import { receiptStatus } from "@/lib/receipt-status";

export const instant = false;

export default async function ProvinceReceiptDetailPage(
  props: PageProps<"/province/[id]">,
) {
  await io();
  const user = await requireProvinceUser();
  const { id } = await props.params;
  const dispatch = await getProvinceDispatch(user, id);

  if (!dispatch) {
    notFound();
  }

  const status = receiptStatus(dispatch);
  const receiptByVehicle = new Map(
    dispatch.receipt?.vehicles.map((line) => [line.dispatchVehicleId, line]) ?? [],
  );

  return (
    <AppShell user={user} title={dispatch.challanNumber}>
      <PageHeader
        eyebrow={user.province ?? "Province"}
        title={dispatch.challanNumber}
        description={`${dispatch.warehouse.code} · ${passcoZoneName(dispatch.warehouse)} · ${formatKarachiDate(dispatch.dispatchDate)}`}
        actions={
          <ButtonLink href="/province" variant="secondary">
            Back to receipts
          </ButtonLink>
        }
      />

      <Card>
        <div className="mb-5 flex items-center justify-between gap-3">
          <h3 className="text-lg font-semibold">Load summary</h3>
          <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
        </div>
        <dl className="grid gap-4 md:grid-cols-2">
          <Item label="Wheat type" value={dispatch.wheatType === "LOCAL" ? "Local" : "Imported"} />
          <Item label="Sent" value={formatKg(dispatch.releasedKg)} />
          <Item
            label="Destination"
            value={shownJoin(
              [dispatch.destinationPlace, dispatch.destinationDistrict, dispatch.destinationProvince],
              ", ",
            )}
          />
          <Item
            label="Received"
            value={dispatch.receipt ? formatKg(dispatch.receipt.receivedKg) : "Waiting for arrival"}
          />
        </dl>
      </Card>

      <div className="mt-6 space-y-4">
        {dispatch.vehicles.map((vehicle) => {
          const line = receiptByVehicle.get(vehicle.id);
          return (
            <Card key={vehicle.id}>
              <h3 className="text-lg font-semibold">Vehicle {vehicle.sortOrder}</h3>
              <dl className="mt-4 grid gap-4 md:grid-cols-2">
                <Item label="Vehicle" value={shownJoin([vehicle.vehicleRegistration, vehicle.vehicleType])} />
                <Item label="Driver" value={shownText(vehicle.driverName)} />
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
                      : "Not recorded yet"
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
                    <Item label="Reason" value={shownText(line.reason)} />
                  </>
                ) : null}
              </dl>
            </Card>
          );
        })}
      </div>

      {dispatch.receipt ? (
        <Card className="mt-6">
          <h3 className="text-lg font-semibold">Acknowledgment</h3>
          <dl className="mt-4 grid gap-4 md:grid-cols-2">
            <Item label="Received by" value={dispatch.receipt.receivedBy.name} />
            <Item label="Received at" value={formatKarachiDateTime(dispatch.receipt.receivedAt)} />
            <Item label="Received total" value={formatKg(dispatch.receipt.receivedKg)} />
            <Item label="Damaged total" value={formatKg(dispatch.receipt.damagedKg)} />
            <Item label="Remarks" value={shownText(dispatch.receipt.remarks)} />
          </dl>
        </Card>
      ) : dispatch.status === "ACTIVE" ? (
        <Card className="mt-6">
          <h3 className="text-lg font-semibold">Record receipt</h3>
          <p className="mt-1 mb-4 text-sm text-muted">
            Enter how much came from each vehicle. If the quantity is short, or some wheat is damaged, write the reason.
          </p>
          <ProvinceReceiptForm
            dispatchId={dispatch.id}
            vehicles={dispatch.vehicles.map((vehicle) => ({
              id: vehicle.id,
              sortOrder: vehicle.sortOrder,
              registration: vehicle.vehicleRegistration,
              sentKg: Number(vehicle.quantityKg.toString()),
              sentLabel: formatKg(vehicle.quantityKg),
            }))}
          />
        </Card>
      ) : null}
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
