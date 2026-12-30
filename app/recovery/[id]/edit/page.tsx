import { notFound } from "next/navigation";
import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { RecoveryForm } from "@/components/recovery-form";
import { ButtonLink, PageHeader } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/dal";
import { dateInputValue, todayInKarachi } from "@/lib/datetime";
import { passcoZoneName } from "@/lib/passco-calc";
import { quantityEntryFromStored } from "@/lib/quantity-entry";
import { getRecoveryForUser, listRecoveryWarehouses } from "@/lib/queries";

export const instant = false;

export default async function EditRecoveryPage(props: PageProps<"/recovery/[id]/edit">) {
  await io();
  const user = await requireSuperAdmin();
  const { id } = await props.params;
  const [recovery, warehouses] = await Promise.all([
    getRecoveryForUser(user, id),
    listRecoveryWarehouses(user),
  ]);

  if (!recovery) {
    notFound();
  }

  const warehouseOptions = warehouses.some((warehouse) => warehouse.id === recovery.warehouseId)
    ? warehouses
    : [
        ...warehouses,
        {
          id: recovery.warehouse.id,
          name: recovery.warehouse.name,
          code: recovery.warehouse.code,
        },
      ];

  return (
    <AppShell user={user} title={`Edit ${recovery.recoveryNumber}`}>
      <PageHeader
        eyebrow="Recovery"
        title={`Edit ${recovery.recoveryNumber}`}
        description="Correct the recovery date or figures. Warehouse stock is reversed and applied again when you save."
        actions={
          <ButtonLink href={`/recovery/${recovery.id}`} variant="secondary">
            Back to Recovery
          </ButtonLink>
        }
      />

      <RecoveryForm
        recoveryId={recovery.id}
        today={todayInKarachi()}
        warehouses={warehouseOptions.map((warehouse) => ({
          id: warehouse.id,
          name: passcoZoneName(warehouse),
          code: warehouse.code,
        }))}
        requireAllFields={false}
        initial={{
          warehouseId: recovery.warehouseId,
          wheatType: recovery.wheatType,
          recoveryDate: dateInputValue(recovery.recoveryDate),
          place: recovery.place,
          recoveredFromName: recovery.recoveredFromName,
          recoveredFromFather: recovery.recoveredFromFather,
          recoveredFromCnic: recovery.recoveredFromCnic,
          recoveredFromPhone: recovery.recoveredFromPhone,
          recoveredFromAddress: recovery.recoveredFromAddress,
          recoveringOfficerName: recovery.recoveringOfficerName,
          firCaseNumber: recovery.firCaseNumber ?? "",
          reason: recovery.reason,
          remarks: recovery.remarks ?? "",
          good: quantityEntryFromStored({
            unit: recovery.goodUnit,
            kg: recovery.goodKg,
            bagWeightKg: recovery.goodBagWeightKg,
            bags: recovery.goodBags,
          }),
          damaged: quantityEntryFromStored({
            unit: recovery.damagedUnit,
            kg: recovery.damagedKg,
            bagWeightKg: recovery.damagedBagWeightKg,
            bags: recovery.damagedBags,
          }),
        }}
      />
    </AppShell>
  );
}
