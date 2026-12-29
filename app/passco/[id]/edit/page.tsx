import { notFound } from "next/navigation";
import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { PasscoReportForm } from "@/components/passco-report-form";
import { ButtonLink, Card, PageHeader } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/dal";
import { getPasscoStockReport } from "@/lib/queries";

export const instant = false;

export default async function EditPasscoReportPage(
  props: PageProps<"/passco/[id]/edit">,
) {
  await io();
  const user = await requireSuperAdmin();
  const { id } = await props.params;
  const report = await getPasscoStockReport(id);

  if (!report) {
    notFound();
  }

  return (
    <AppShell user={user} title="Edit PASSCO report">
      <PageHeader
        eyebrow="PASSCO"
        title="Edit report details"
        description="Update the source and dates for this PASSCO report."
        actions={
          <ButtonLink href={`/passco/${report.id}`} variant="secondary">
            Back to report
          </ButtonLink>
        }
      />
      <Card>
        <PasscoReportForm
          report={{
            id: report.id,
            source: report.source,
            stockDate: report.stockDate.toISOString().slice(0, 10),
            openingCarriedFrom: report.openingCarriedFrom.toISOString().slice(0, 10),
          }}
        />
      </Card>
    </AppShell>
  );
}
