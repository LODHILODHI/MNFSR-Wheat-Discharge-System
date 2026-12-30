import { notFound } from "next/navigation";
import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { StockOutForm } from "@/components/stock-out-form";
import { ButtonLink, PageHeader } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/dal";
import { dateInputValue, todayInKarachi } from "@/lib/datetime";
import { decimalString, toDecimal } from "@/lib/decimal";
import { passcoZoneName } from "@/lib/passco-calc";
import { quantityEntryFromStored } from "@/lib/quantity-entry";
import { getDispatchForUser, listGoodStockForDispatch, listSetupReadyWarehouses } from "@/lib/queries";

export const instant = false;

export default async function EditStockOutPage(props: PageProps<"/stock-out/[id]/edit">) {
  await io();
  const user = await requireSuperAdmin();
  const { id } = await props.params;
  const [dispatch, warehouses, balances] = await Promise.all([
    getDispatchForUser(user, id),
    listSetupReadyWarehouses(),
    listGoodStockForDispatch(user),
  ]);

  if (!dispatch) {
    notFound();
  }

  const restoredBalances = balances.map((balance) => ({
    warehouseId: balance.warehouseId,
    wheatType: balance.wheatType,
    bagWeightKg: decimalString(balance.bagWeightKg),
    bags: balance.bags,
    quantityKg: decimalString(balance.quantityKg),
  }));

  const matching = restoredBalances.find(
    (balance) =>
      balance.warehouseId === dispatch.warehouseId && balance.wheatType === dispatch.wheatType,
  );
  if (matching) {
    matching.quantityKg = decimalString(toDecimal(matching.quantityKg).add(dispatch.releasedKg));
    matching.bags += Number(dispatch.releasedKg.toFixed(0));
  } else {
    restoredBalances.push({
      warehouseId: dispatch.warehouseId,
      wheatType: dispatch.wheatType,
      bagWeightKg: "1.000",
      bags: Number(dispatch.releasedKg.toFixed(0)),
      quantityKg: decimalString(dispatch.releasedKg),
    });
  }

  const warehouseOptions = warehouses.some((warehouse) => warehouse.id === dispatch.warehouseId)
    ? warehouses
    : [
        ...warehouses,
        {
          id: dispatch.warehouse.id,
          name: dispatch.warehouse.name,
          code: dispatch.warehouse.code,
        },
      ];

  return (
    <AppShell user={user} title={`Edit ${dispatch.challanNumber}`}>
      <PageHeader
        eyebrow="Stock Out"
        title={`Edit ${dispatch.challanNumber}`}
        description="Correct the Stock Out date or figures. Warehouse stock is reversed and applied again when you save."
        actions={
          <ButtonLink href={`/stock-out/${dispatch.id}`} variant="secondary">
            Back to Stock Out
          </ButtonLink>
        }
      />

      <StockOutForm
        dispatchId={dispatch.id}
        photosOptional
        today={todayInKarachi()}
        warehouses={warehouseOptions.map((warehouse) => ({
          id: warehouse.id,
          name: passcoZoneName(warehouse),
          code: warehouse.code,
        }))}
        balances={restoredBalances}
        requireAllFields={false}
        initial={{
          warehouseId: dispatch.warehouseId,
          wheatType: dispatch.wheatType,
          dispatchDate: dateInputValue(dispatch.dispatchDate),
          released: quantityEntryFromStored({
            unit: dispatch.releasedUnit,
            kg: dispatch.releasedKg,
            bagWeightKg: dispatch.releasedBagWeightKg,
            bags: dispatch.releasedBags,
          }),
          destinationPlace: dispatch.destinationPlace,
          destinationProvince: dispatch.destinationProvince,
          destinationDistrict: dispatch.destinationDistrict,
          destinationAddress: dispatch.destinationAddress,
          receiverName: dispatch.receiverName,
          receiverPhone: dispatch.receiverPhone,
          vehicles: (dispatch.vehicles.length > 0
            ? dispatch.vehicles
            : [
                {
                  quantityUnit: dispatch.releasedUnit,
                  quantityKg: dispatch.releasedKg,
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
                  plateVisibleConfirmed: dispatch.plateVisibleConfirmed,
                },
              ]
          ).map((vehicle) => ({
            quantity: quantityEntryFromStored({
              unit: vehicle.quantityUnit,
              kg: vehicle.quantityKg,
              bagWeightKg: vehicle.bagWeightKg,
              bags: vehicle.bags,
            }),
            vehicleRegistration: vehicle.vehicleRegistration,
            vehicleType: vehicle.vehicleType,
            transporter: vehicle.transporter,
            driverName: vehicle.driverName,
            driverCnic: vehicle.driverCnic,
            driverPhone: vehicle.driverPhone,
            licenceNumber: vehicle.licenceNumber,
            licenceExpiry: vehicle.licenceExpiry ? dateInputValue(vehicle.licenceExpiry) : "",
            plateVisible: vehicle.plateVisibleConfirmed,
          })),
        }}
      />
    </AppShell>
  );
}
