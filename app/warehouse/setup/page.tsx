import { redirect } from "next/navigation";
import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { SetupForm } from "@/components/setup-form";
import { PageHeader } from "@/components/ui";
import { requirePasswordChanged } from "@/lib/dal";
import { prisma } from "@/lib/prisma";

export const instant = false;

export default async function WarehouseSetupPage() {
  await io();
  const user = await requirePasswordChanged();

  if (user.role === "PROVINCE") {
    redirect("/province");
  }

  if (user.role !== "ADMIN" || !user.warehouseId) {
    redirect("/dashboard");
  }

  const warehouse = await prisma.warehouse.findUnique({
    where: { id: user.warehouseId },
  });

  if (!warehouse) {
    redirect("/dashboard");
  }

  if (warehouse.setupCompletedAt) {
    redirect("/warehouse");
  }

  return (
    <AppShell user={user} title="Warehouse setup">
      <PageHeader
        eyebrow={warehouse.code}
        title="One-time warehouse setup"
        description={`Enter capacity, in-charge details, and opening stock for ${warehouse.name}. This can be submitted only once.`}
      />
      <SetupForm warehouseId={warehouse.id} />
    </AppShell>
  );
}
