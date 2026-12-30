import { notFound } from "next/navigation";
import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { BrandMark } from "@/components/brand-mark";
import { PrintButton } from "@/components/print-button";
import { ButtonLink, Card, PageHeader } from "@/components/ui";
import { requireAppUser } from "@/lib/dal";
import { formatKarachiDateTime } from "@/lib/datetime";
import { shownJoin } from "@/lib/display-text";
import { formatKg } from "@/lib/decimal";
import { formatStoredQuantity } from "@/lib/quantity-entry";
import { getDispatchForUser } from "@/lib/queries";

export const instant = false;

export default async function GatePassPage(
  props: PageProps<"/stock-out/[id]/gate-pass">,
) {
  await io();
  const user = await requireAppUser();
  const { id } = await props.params;
  const dispatch = await getDispatchForUser(user, id);

  if (!dispatch) {
    notFound();
  }

  return (
    <AppShell user={user} title="Gate pass">
      <div className="no-print">
        <PageHeader
          eyebrow="Gate pass"
          title={dispatch.challanNumber}
          description="Print this pass for the vehicles leaving the warehouse."
          actions={
            <>
              <ButtonLink href={`/stock-out/${dispatch.id}`} variant="secondary">
                Back to Stock Out
              </ButtonLink>
              <PrintButton />
            </>
          }
        />
      </div>

      <Card>
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="section-kicker">MNFSR Wheat Discharge</p>
            <h2 className="mt-2 text-2xl font-semibold">Gate pass</h2>
            <p className="mt-1 text-sm text-muted">{dispatch.challanNumber}</p>
          </div>
          <BrandMark size={72} />
        </div>
        <dl className="mt-6 grid gap-4 md:grid-cols-2">
          <Item label="Warehouse" value={`${dispatch.warehouse.name} (${dispatch.warehouse.code})`} />
          <Item label="Date" value={formatKarachiDateTime(dispatch.createdAt)} />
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
          <Item
            label="Destination"
            value={shownJoin(
              [dispatch.destinationPlace, dispatch.destinationDistrict, dispatch.destinationProvince],
              ", ",
            )}
          />
          <Item label="Receiver" value={shownJoin([dispatch.receiverName, dispatch.receiverPhone])} />
          <Item label="Vehicles" value={String(dispatch.vehicles.length || 1)} />
        </dl>
        <table className="data-table mt-6">
          <thead>
            <tr>
              <th>Vehicle</th>
              <th>Quantity</th>
              <th>Driver</th>
            </tr>
          </thead>
          <tbody>
            {(dispatch.vehicles.length > 0
              ? dispatch.vehicles
              : [
                  {
                    id: dispatch.id,
                    vehicleRegistration: dispatch.vehicleRegistration,
                    quantityKg: dispatch.releasedKg,
                    quantityUnit: dispatch.releasedUnit,
                    bagWeightKg: dispatch.releasedBagWeightKg,
                    bags: dispatch.releasedBags,
                    driverName: dispatch.driverName,
                    driverCnic: dispatch.driverCnic,
                  },
                ]
            ).map((vehicle) => (
              <tr key={vehicle.id}>
                <td>{vehicle.vehicleRegistration || "—"}</td>
                <td>
                  {formatStoredQuantity({
                    unit: vehicle.quantityUnit,
                    kg: vehicle.quantityKg,
                    bagWeightKg: vehicle.bagWeightKg,
                    bags: vehicle.bags,
                  })}
                </td>
                <td>
                  {shownJoin([vehicle.driverName, vehicle.driverCnic])}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <table className="data-table mt-6">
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
      </Card>
    </AppShell>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium tracking-wide text-muted uppercase">{label}</dt>
      <dd className="mt-1 font-medium">{value}</dd>
    </div>
  );
}
