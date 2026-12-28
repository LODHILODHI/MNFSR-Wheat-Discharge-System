import { notFound, redirect } from "next/navigation";
import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { SetupForm } from "@/components/setup-form";
import { ButtonLink, PageHeader } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/dal";
import { getWarehouseForUser } from "@/lib/queries";

export const instant = false;

export default async function SuperAdminWarehouseSetupPage(
  props: PageProps<"/warehouses/[id]/setup">,
) {
  await io();
  const user = await requireSuperAdmin();
  const { id } = await props.params;
  const warehouse = await getWarehouseForUser(user, id);

  if (!warehouse) {
    notFound();
  }

  if (warehouse.setupCompletedAt) {
    redirect(`/warehouses/${warehouse.id}`);
  }

  return (
    <AppShell user={user} title="Warehouse setup">
      <PageHeader
        eyebrow={warehouse.code}
        title="One-time warehouse setup"
        description={`Complete setup for ${warehouse.name}. After submit, setup is locked.`}
        actions={
          <ButtonLink href={`/warehouses/${warehouse.id}`} variant="secondary">
            Back to warehouse
          </ButtonLink>
        }
      />
      <SetupForm warehouseId={warehouse.id} />
    </AppShell>
  );
}
