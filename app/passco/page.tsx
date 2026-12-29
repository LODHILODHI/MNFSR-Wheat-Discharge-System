import { redirect } from "next/navigation";
import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { Card } from "@/components/ui";
import { requireAppUser } from "@/lib/dal";
import { getCanonicalPasscoReport } from "@/lib/queries";

export const instant = false;

export default async function PasscoReportsPage() {
  await io();
  const user = await requireAppUser();

  if (user.role === "ADMIN" && !user.warehouseId) {
    return (
      <AppShell user={user} title="PASSCO report">
        <Card>
          <p className="text-sm text-muted">This admin account is not assigned to a warehouse.</p>
        </Card>
      </AppShell>
    );
  }

  const report = await getCanonicalPasscoReport();
  if (!report) {
    return (
      <AppShell user={user} title="PASSCO report">
        <Card>
          <p className="text-sm text-muted">No PASSCO report is stored. Current stock changes only through Stock Out and Recovery.</p>
        </Card>
      </AppShell>
    );
  }

  redirect(`/passco/${report.id}`);
}
