import Link from "next/link";
import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { ButtonLink, Card, PageHeader } from "@/components/ui";
import { requireAppUser } from "@/lib/dal";
import { formatKarachiDate } from "@/lib/datetime";
import { decimalString } from "@/lib/decimal";
import { listPasscoReports, listPasscoReportsForWarehouse } from "@/lib/queries";

export const instant = false;

export default async function PasscoReportsPage() {
  await io();
  const user = await requireAppUser();

  if (user.role === "ADMIN" && !user.warehouseId) {
    return (
      <AppShell user={user} title="PASSCO reports">
        <Card>
          <p className="text-sm text-muted">This admin account is not assigned to a warehouse.</p>
        </Card>
      </AppShell>
    );
  }

  const adminReports =
    user.role === "ADMIN" && user.warehouseId
      ? await listPasscoReportsForWarehouse(user.warehouseId)
      : [];
  const superReports = user.role === "SUPER_ADMIN" ? await listPasscoReports() : [];
  const reports = user.role === "ADMIN" ? adminReports : superReports;

  return (
    <AppShell user={user} title="PASSCO reports" wide>
      <PageHeader
        eyebrow="PASSCO"
        title="PASSCO reports"
        description={
          user.role === "SUPER_ADMIN"
            ? "Open a dated report, add warehouse figures, and download the selected report."
            : "Open a dated report for your warehouse, add or update your figures, and download it."
        }
        actions={
          user.role === "SUPER_ADMIN" ? (
            <ButtonLink href="/passco/new">New PASSCO report</ButtonLink>
          ) : undefined
        }
      />

      {reports.length === 0 ? (
        <Card>
          <p className="text-sm text-muted">
            {user.role === "SUPER_ADMIN"
              ? "No PASSCO reports yet. Create the first dated report."
              : "No PASSCO reports yet. Super Admin will create the dated report first."}
          </p>
        </Card>
      ) : (
        <div className="grid gap-3">
          {reports.map((report) => {
            const warehouseZone = "zones" in report ? report.zones[0] : null;
            const zoneCount = "_count" in report ? report._count.zones : warehouseZone ? 1 : 0;
            const closing =
              "zones" in report
                ? warehouseZone
                  ? `${decimalString(warehouseZone.closingTotal)} MT`
                  : "Not entered"
                : `${decimalString(report.closingTotal)} MT`;

            return (
              <Link
                key={report.id}
                href={`/passco/${report.id}`}
                className="card flex flex-col gap-3 p-5 hover:bg-mint/40 md:flex-row md:items-center md:justify-between"
              >
                <div>
                  <p className="section-kicker">{formatKarachiDate(report.stockDate)}</p>
                  <h3 className="mt-1 text-lg font-semibold">{report.source}</h3>
                  <p className="mt-1 text-sm text-muted">
                    {user.role === "SUPER_ADMIN"
                      ? `${zoneCount} warehouse${zoneCount === 1 ? "" : "s"} on this report`
                      : warehouseZone
                        ? "Your warehouse figures are saved"
                        : "Your warehouse figures are not entered yet"}
                  </p>
                </div>
                <div className="text-left md:text-right">
                  <p className="text-xs font-semibold tracking-[0.08em] text-muted uppercase">Closing</p>
                  <p className="text-lg font-semibold text-brand">{closing}</p>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
