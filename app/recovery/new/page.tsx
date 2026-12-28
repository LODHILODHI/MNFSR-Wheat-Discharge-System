import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { RecoveryForm } from "@/components/recovery-form";
import { ButtonLink, PageHeader } from "@/components/ui";
import { requireAppUser } from "@/lib/dal";
import { todayInKarachi } from "@/lib/datetime";
import { decimalString } from "@/lib/decimal";
import { listRecoveryWarehouses } from "@/lib/queries";

export const instant = false;

export default async function NewRecoveryPage() {
  await io();
  const user = await requireAppUser();
  const warehouses = await listRecoveryWarehouses(user);

  return (
    <AppShell user={user} title="New recovery">
      <PageHeader
        eyebrow="Recovery"
        title="Record recovery"
        description="Enter the recovered wheat, the person it came from, and the recovery details. Good bags add stock. Damaged bags stay separate."
        actions={
          <ButtonLink href="/recovery" variant="secondary">
            Back to Recovery
          </ButtonLink>
        }
      />

      {warehouses.length === 0 ? (
        <div className="card p-6">
          <p className="text-sm text-muted">
            No warehouse has completed setup yet. Finish setup before recording recovery.
          </p>
        </div>
      ) : (
        <RecoveryForm
          lockedWarehouseId={user.role === "ADMIN" ? user.warehouseId ?? undefined : undefined}
          today={todayInKarachi()}
          warehouses={warehouses.map((warehouse) => ({
            id: warehouse.id,
            name: warehouse.name,
            code: warehouse.code,
            capacityKg: decimalString(warehouse.capacityKg),
            currentKg: decimalString(warehouse.currentKg),
          }))}
        />
      )}
    </AppShell>
  );
}
