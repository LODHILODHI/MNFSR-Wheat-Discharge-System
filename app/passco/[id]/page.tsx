import Link from "next/link";
import { notFound } from "next/navigation";
import { io } from "next/cache";
import { deletePasscoReportAction, deletePasscoZoneAction } from "@/app/actions/passco";
import { AppShell } from "@/components/app-shell";
import { PasscoCollapsibleZones } from "@/components/passco-collapsible-zones";
import { PASSCO_METRICS, PasscoReportHeader, PasscoWarehousePosition } from "@/components/passco-stock-panels";
import { PasscoReportPicker } from "@/components/passco-report-picker";
import { ConfirmSubmitButton } from "@/components/confirm-submit-button";
import { ButtonLink, Card, PageHeader } from "@/components/ui";
import { requireAppUser } from "@/lib/dal";
import { decimalString } from "@/lib/decimal";
import { buildPasscoCalculationCheck } from "@/lib/passco-check";
import { getPasscoStockReportForUser, listPasscoReports } from "@/lib/queries";

export const instant = false;

export default async function PasscoReportDetailPage(
  props: PageProps<"/passco/[id]">,
) {
  await io();
  const user = await requireAppUser();
  const { id } = await props.params;
  if (user.role === "ADMIN" && !user.warehouseId) {
    return (
      <AppShell user={user} title="PASSCO report">
        <Card>
          <p className="text-sm text-muted">This admin account is not assigned to a warehouse.</p>
        </Card>
      </AppShell>
    );
  }

  const [report, reports] = await Promise.all([
    getPasscoStockReportForUser(user, id),
    listPasscoReports(),
  ]);

  if (!report) {
    notFound();
  }

  const visibleZones = report.zones;
  const ownZone = visibleZones[0] ?? null;
  const downloadQuery = new URLSearchParams({
    type: "passco",
    reportId: report.id,
  });
  if (user.role === "ADMIN" && user.warehouseId) {
    downloadQuery.set("warehouseId", user.warehouseId);
  }

  return (
    <AppShell user={user} title="PASSCO report" wide>
      <PageHeader
        eyebrow="PASSCO"
        title={report.source}
        description="Choose a dated report to view its figures, calculation, and download."
        actions={
          <>
            <ButtonLink href="/passco" variant="secondary">
              All reports
            </ButtonLink>
            <ButtonLink href={`/api/reports/export?${downloadQuery.toString()}&format=csv`} variant="secondary">
              Download CSV
            </ButtonLink>
            <ButtonLink href={`/api/reports/export?${downloadQuery.toString()}&format=xls`} variant="secondary">
              Download Excel
            </ButtonLink>
            {user.role === "SUPER_ADMIN" ? (
              <ButtonLink href={`/passco/${report.id}/edit`} variant="secondary">
                Edit details
              </ButtonLink>
            ) : null}
            <ButtonLink href={`/passco/${report.id}/warehouse`}>
              {ownZone && user.role === "ADMIN" ? "Edit my figures" : "Add warehouse figures"}
            </ButtonLink>
          </>
        }
      />

      <div className="card mb-5 p-4">
        <PasscoReportPicker
          currentId={report.id}
          reports={reports.map((item) => ({
            id: item.id,
            label: `${item.stockDate.toISOString().slice(0, 10)} · ${item.source}`,
          }))}
        />
      </div>

      <div className="space-y-5">
        <PasscoReportHeader report={report} />

        {user.role === "ADMIN" ? (
          ownZone ? (
            <div className="space-y-4">
              <PasscoWarehousePosition report={report} zone={ownZone} />
              <form action={deletePasscoZoneAction}>
                <input type="hidden" name="zoneId" value={ownZone.id} />
                <ConfirmSubmitButton message="Delete your warehouse figures from this PASSCO report?">
                  Delete my figures
                </ConfirmSubmitButton>
              </form>
            </div>
          ) : (
            <Card>
              <p className="text-sm text-muted">
                Your warehouse is not on this report yet. Add your figures to calculate totals automatically.
              </p>
            </Card>
          )
        ) : (
          <>
            <PasscoCollapsibleZones
              grandTotal={{
                openingTotal: decimalString(report.openingTotal),
                totalLossesTotal: decimalString(report.totalLossesTotal),
                dispatchTotal: decimalString(report.dispatchTotal),
                closingTotal: decimalString(report.closingTotal),
              }}
              zones={visibleZones.map((zone) => ({
                id: zone.id,
                srNo: zone.srNo,
                zone: zone.zone,
                warehouseId: zone.warehouse?.id ?? null,
                warehouseCode: zone.warehouse?.code ?? null,
                adminName: zone.warehouse?.users[0]?.name ?? null,
                openingTotal: decimalString(zone.openingTotal),
                totalLossesTotal: decimalString(zone.totalLossesTotal),
                dispatchTotal: decimalString(zone.dispatchTotal),
                closingTotal: decimalString(zone.closingTotal),
                heads: PASSCO_METRICS.map(([metric, label]) => ({
                  label,
                  local: decimalString(zone[`${metric}Local`]),
                  imported: decimalString(zone[`${metric}Imported`]),
                  total: decimalString(zone[`${metric}Total`]),
                })),
                calculation: buildPasscoCalculationCheck(zone),
              }))}
            />

            <Card>
              <h3 className="text-lg font-semibold">Warehouse figures</h3>
              <div className="mt-4 grid gap-2">
                {visibleZones.map((zone) => (
                  <div
                    key={zone.id}
                    className="flex flex-col gap-3 rounded-2xl border border-line surface-row px-4 py-3 md:flex-row md:items-center md:justify-between"
                  >
                    <div>
                      <p className="font-medium">
                        {zone.warehouse?.code ?? zone.zone} · {zone.zone}
                      </p>
                      <p className="text-sm text-muted">Closing {decimalString(zone.closingTotal)} MT</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {zone.warehouseId ? (
                        <Link
                          href={`/passco/${report.id}/warehouse?warehouseId=${zone.warehouseId}`}
                          className="btn btn-secondary"
                        >
                          Edit
                        </Link>
                      ) : null}
                      <form action={deletePasscoZoneAction}>
                        <input type="hidden" name="zoneId" value={zone.id} />
                        <ConfirmSubmitButton message={`Delete ${zone.zone} figures from this PASSCO report?`}>
                          Delete
                        </ConfirmSubmitButton>
                      </form>
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <form action={deletePasscoReportAction}>
              <input type="hidden" name="reportId" value={report.id} />
              <ConfirmSubmitButton message="Delete this whole PASSCO report and every warehouse figure on it?">
                Delete this report
              </ConfirmSubmitButton>
            </form>
          </>
        )}
      </div>
    </AppShell>
  );
}
