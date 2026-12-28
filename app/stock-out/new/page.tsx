import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { StockOutForm } from "@/components/stock-out-form";
import { ButtonLink, PageHeader } from "@/components/ui";
import { requireAppUser } from "@/lib/dal";
import { decimalString } from "@/lib/decimal";
import { listGoodStockForDispatch, listSetupReadyWarehouses } from "@/lib/queries";

export const instant = false;

export default async function NewStockOutPage() {
  await io();
  const user = await requireAppUser();
  const [warehouses, balances] = await Promise.all([
    user.role === "SUPER_ADMIN"
      ? listSetupReadyWarehouses()
      : Promise.resolve(
          user.warehouseId
            ? [
                {
                  id: user.warehouseId,
                  name: user.warehouseName ?? "Warehouse",
                  code: user.warehouseCode ?? "",
                },
              ]
            : [],
        ),
    listGoodStockForDispatch(user),
  ]);

  return (
    <AppShell user={user} title="New Stock Out">
      <PageHeader
        eyebrow="Stock Out"
        title="Record Stock Out"
        description="Release GOOD stock for one truck. Mixed bag weights are allowed. Local and imported wheat stay separate."
        actions={
          <ButtonLink href="/stock-out" variant="secondary">
            Back to Stock Out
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
          lockedWarehouseId={user.role === "ADMIN" ? user.warehouseId ?? undefined : undefined}
          warehouses={warehouses.map((warehouse) => ({
            id: warehouse.id,
            name: warehouse.name,
            code: warehouse.code,
          }))}
          balances={balances.map((balance) => ({
            warehouseId: balance.warehouseId,
            wheatType: balance.wheatType,
            bagWeightKg: decimalString(balance.bagWeightKg),
            bags: balance.bags,
            quantityKg: decimalString(balance.quantityKg),
          }))}
        />
      )}
    </AppShell>
  );
}
