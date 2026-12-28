import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { StockInForm } from "@/components/stock-in-form";
import { ButtonLink, PageHeader } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/dal";
import { todayInKarachi } from "@/lib/datetime";
import { listSetupReadyWarehouses } from "@/lib/queries";

export const instant = false;

export default async function NewStockInPage() {
  await io();
  const user = await requireSuperAdmin();
  const warehouses = await listSetupReadyWarehouses();

  return (
    <AppShell user={user} title="New Stock In">
      <PageHeader
        eyebrow="Stock In"
        title="Record Stock In"
        description="Choose a warehouse that has completed setup. Totals cannot exceed remaining capacity."
        actions={
          <ButtonLink href="/stock-in" variant="secondary">
            Back to Stock In
          </ButtonLink>
        }
      />

      {warehouses.length === 0 ? (
        <div className="card p-6">
          <p className="text-sm text-muted">
            No warehouse has completed setup yet. Finish setup before recording
            Stock In.
          </p>
        </div>
      ) : (
        <StockInForm
          warehouses={warehouses.map((warehouse) => ({
            id: warehouse.id,
            name: warehouse.name,
            code: warehouse.code,
          }))}
          today={todayInKarachi()}
        />
      )}
    </AppShell>
  );
}
