import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { StockOutForm } from "@/components/stock-out-form";
import { ButtonLink, PageHeader } from "@/components/ui";
import { requireAppUser } from "@/lib/dal";
import { todayInKarachi } from "@/lib/datetime";
import { decimalString } from "@/lib/decimal";
import { passcoZoneName } from "@/lib/passco-calc";
import { listGoodStockForDispatch, listSetupReadyWarehouses } from "@/lib/queries";

export const instant = false;

function requestedWarehouseId(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function NewStockOutPage(props: PageProps<"/stock-out/new">) {
  await io();
  const user = await requireAppUser();
  const searchParams = await props.searchParams;
  const [warehouses, balances] = await Promise.all([
    user.role === "SUPER_ADMIN"
      ? listSetupReadyWarehouses()
      : Promise.resolve(
          user.warehouseId
            ? [
                {
                  id: user.warehouseId,
                  name: passcoZoneName({ name: user.warehouseName ?? "Warehouse" }),
                  code: user.warehouseCode ?? "",
                },
              ]
            : [],
        ),
    listGoodStockForDispatch(user),
  ]);

  const requestedId = requestedWarehouseId(searchParams.warehouseId);
  const lockedWarehouseId =
    user.role === "ADMIN"
      ? user.warehouseId ?? undefined
      : warehouses.some((warehouse) => warehouse.id === requestedId)
        ? requestedId
        : undefined;
  const backHref = lockedWarehouseId && user.role === "SUPER_ADMIN"
    ? `/warehouses/${lockedWarehouseId}`
    : "/stock-out";

  return (
    <AppShell user={user} title="New Stock Out">
      <PageHeader
        eyebrow="Stock Out"
        title="Record Stock Out"
        description={
          user.role === "SUPER_ADMIN"
            ? "Release GOOD stock for one destination. Warehouse, wheat type, and quantity stay required. Other Stock Out details can be left empty."
            : "Release GOOD stock for one destination. Enter quantity in kg, MT, or bags, then split that quantity across the vehicles. Local and imported wheat stay separate."
        }
        actions={
          <ButtonLink href={backHref} variant="secondary">
            {lockedWarehouseId && user.role === "SUPER_ADMIN"
              ? "Back to warehouse"
              : "Back to Stock Out"}
          </ButtonLink>
        }
      />

      {warehouses.length === 0 ? (
        <div className="card p-6">
          <p className="text-sm text-muted">
            No warehouse has completed setup yet. Finish setup before recording Stock Out.
          </p>
        </div>
      ) : (
        <StockOutForm
          lockedWarehouseId={lockedWarehouseId}
          warehouses={warehouses.map((warehouse) => ({
            id: warehouse.id,
            name: passcoZoneName(warehouse),
            code: warehouse.code,
          }))}
          balances={balances.map((balance) => ({
            warehouseId: balance.warehouseId,
            wheatType: balance.wheatType,
            bagWeightKg: decimalString(balance.bagWeightKg),
            bags: balance.bags,
            quantityKg: decimalString(balance.quantityKg),
          }))}
          requireAllFields={user.role !== "SUPER_ADMIN"}
          today={todayInKarachi()}
        />
      )}
    </AppShell>
  );
}
