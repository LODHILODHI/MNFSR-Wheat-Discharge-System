import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { PasscoReportForm } from "@/components/passco-report-form";
import { ButtonLink, Card, PageHeader } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/dal";
import { todayInKarachi } from "@/lib/datetime";

export const instant = false;

export default async function NewPasscoReportPage() {
  await io();
  const user = await requireSuperAdmin();
  const today = todayInKarachi();

  return (
    <AppShell user={user} title="New PASSCO report">
      <PageHeader
        eyebrow="PASSCO"
        title="New PASSCO report"
        description="Create a dated report first, then add warehouse figures. Totals calculate automatically."
        actions={
          <ButtonLink href="/passco" variant="secondary">
            Back to reports
          </ButtonLink>
        }
      />
      <Card>
        <PasscoReportForm
          report={{
            id: "",
            source: "PASSCO: Zone-wise Position of Wheat Stock",
            stockDate: today,
            openingCarriedFrom: today,
          }}
        />
      </Card>
    </AppShell>
  );
}
