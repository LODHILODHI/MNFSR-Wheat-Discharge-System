import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { PrintButton } from "@/components/print-button";
import { ReportPreview } from "@/components/report-preview";
import { ButtonLink, Card, PageHeader } from "@/components/ui";
import { requireAppUser } from "@/lib/dal";
import { buildReport, parseReportFilters, reportQuery } from "@/lib/reports";

export const instant = false;

export default async function ReportsPrintPage(props: PageProps<"/reports/print">) {
  await io();
  const user = await requireAppUser();

  if (user.role === "ADMIN" && !user.warehouseId) {
    return (
      <AppShell user={user} title="Print report">
        <Card>
          <p className="text-sm text-muted">This admin account is not assigned to a warehouse.</p>
        </Card>
      </AppShell>
    );
  }

  const searchParams = await props.searchParams;
  const filters = parseReportFilters(user, searchParams);
  const report = await buildReport(user, filters);

  return (
    <AppShell user={user} title="Print report" wide>
      <div className="no-print">
        <PageHeader
          eyebrow="Reporting"
          title={report.title}
          description={`${report.scopeLabel} · ${report.generatedAt}`}
          actions={
            <>
              <ButtonLink href={`/reports?${reportQuery(filters)}`} variant="secondary">
                Back to reports
              </ButtonLink>
              <PrintButton label="Print report" />
            </>
          }
        />
      </div>
      <div className="mb-5 hidden print:block">
        <p className="text-xs font-semibold tracking-[0.16em] uppercase">MNFSR Wheat Discharge</p>
        <h1 className="mt-1 text-2xl font-semibold">{report.title}</h1>
        <p className="mt-1 text-sm">
          {report.scopeLabel} · Generated {report.generatedAt}
        </p>
      </div>
      <ReportPreview report={report} showAll />
    </AppShell>
  );
}
