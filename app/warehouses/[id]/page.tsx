import Link from "next/link";
import { notFound } from "next/navigation";
import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { WarehouseForm } from "@/components/warehouse-form";
import {
  SetupCallout,
  StockBalanceTable,
  StockLedgerTable,
  StockSummaryCards,
} from "@/components/stock-panels";
import { PasscoReportPicker } from "@/components/passco-report-picker";
import { PasscoWarehousePosition } from "@/components/passco-stock-panels";
import { Tabs } from "@/components/tabs";
import { ButtonLink, Card, PageHeader, StatusBadge } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/dal";
import { currentFiguresFromPassco, remainingCapacityKg } from "@/lib/passco-display";
import {
  getPasscoZoneForUser,
  getWarehouseForUser,
  getWarehouseStockOverview,
  listPasscoReports,
} from "@/lib/queries";

export const instant = false;

export default async function WarehouseDetailPage(
  props: PageProps<"/warehouses/[id]">,
) {
  await io();
  const user = await requireSuperAdmin();
  const { id } = await props.params;
  const warehouse = await getWarehouseForUser(user, id);

  if (!warehouse) {
    notFound();
  }

  const activeAdmin = warehouse.users.find(
    (admin) => admin.isActive && admin.activeWarehouseId === warehouse.id,
  );
  const searchParams = await props.searchParams;
  const requestedReportId = Array.isArray(searchParams.reportId)
    ? searchParams.reportId[0]
    : searchParams.reportId;
  const passcoReports = await listPasscoReports();
  const selectedReportId =
    requestedReportId && passcoReports.some((item) => item.id === requestedReportId)
      ? requestedReportId
      : passcoReports[0]?.id;
  const [overview, passcoZone] = await Promise.all([
    getWarehouseStockOverview(warehouse.id),
    selectedReportId
      ? getPasscoZoneForUser(user, warehouse.id, selectedReportId)
      : Promise.resolve(null),
  ]);
  const selectedReport = passcoReports.find((item) => item.id === selectedReportId);
  const reportOptions = passcoReports.map((item) => ({
    id: item.id,
    label: `${item.stockDate.toISOString().slice(0, 10)} · ${item.source}`,
  }));
  const displayStock = currentFiguresFromPassco(passcoZone, overview.totals);
  const displayRemainingKg = remainingCapacityKg(warehouse.capacityMt, displayStock.totalKg);
  const currentSourceNote = selectedReport
    ? displayStock.fromReport
      ? `Local, imported, and total follow the ${selectedReport.stockDate.toISOString().slice(0, 10)} PASSCO report. The latest report opens by default.`
      : `This warehouse is not on the ${selectedReport.stockDate.toISOString().slice(0, 10)} PASSCO report, so live warehouse stock is shown.`
    : "Real live stock now in this warehouse.";

  return (
    <AppShell user={user} title={warehouse.code} wide>
      <PageHeader
        eyebrow={warehouse.code}
        title={warehouse.name}
        description={`${warehouse.district}, ${warehouse.province}`}
        actions={
          <>
            <ButtonLink href="/warehouses" variant="secondary">
              Back to warehouses
            </ButtonLink>
            <ButtonLink href="/users" variant="secondary">
              Manage admins
            </ButtonLink>
          </>
        }
      />

      {!warehouse.setupCompletedAt ? (
        <div className="mb-6">
          <SetupCallout
            href={`/warehouses/${warehouse.id}/setup`}
            warehouseName={warehouse.name}
          />
        </div>
      ) : (
        <div className="mb-6">
          <Tabs
            defaultTab={
              (Array.isArray(searchParams.tab) ? searchParams.tab[0] : searchParams.tab) === "passco"
                ? "passco"
                : "current"
            }
            tabs={[
              {
                id: "current",
                label: "Current stock",
                hint: currentSourceNote,
                content: (
                  <div className="space-y-6">
                    <StockSummaryCards
                      capacityMt={warehouse.capacityMt}
                      localKg={displayStock.localKg}
                      importedKg={displayStock.importedKg}
                      damagedKg={displayStock.damagedKg}
                      totalKg={displayStock.totalKg}
                      remainingKg={displayRemainingKg}
                    />
                    {passcoReports.length > 0 ? (
                      <PasscoReportPicker
                        currentId={selectedReportId ?? ""}
                        hrefPattern={`/warehouses/${warehouse.id}?tab=current&reportId=:id`}
                        reports={reportOptions}
                      />
                    ) : null}
                    <StockBalanceTable balances={overview.balances} />
                    <StockLedgerTable entries={overview.ledger} />
                  </div>
                ),
              },
              {
                id: "passco",
                label: "PASSCO report",
                hint: "Choose a dated PASSCO report for this warehouse.",
                content: (
                  <div className="space-y-4">
                    {passcoReports.length > 0 ? (
                      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
                        <PasscoReportPicker
                          currentId={selectedReportId ?? ""}
                          hrefPattern={`/warehouses/${warehouse.id}?tab=passco&reportId=:id`}
                          reports={reportOptions}
                        />
                        {selectedReportId ? (
                          <ButtonLink href={`/passco/${selectedReportId}/warehouse?warehouseId=${warehouse.id}`}>
                            {passcoZone ? "Edit figures" : "Add figures"}
                          </ButtonLink>
                        ) : null}
                      </div>
                    ) : null}
                    {passcoZone ? (
                      <PasscoWarehousePosition report={passcoZone.report} zone={passcoZone} />
                    ) : (
                      <Card>
                        <p className="text-sm text-muted">
                          This warehouse is not on the selected PASSCO report yet.
                        </p>
                      </Card>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.3fr_0.7fr]">
        <Card>
          <h3 className="mb-4 text-lg font-semibold">Warehouse details</h3>
          <WarehouseForm
            warehouse={{
              id: warehouse.id,
              name: warehouse.name,
              code: warehouse.code,
              province: warehouse.province,
              district: warehouse.district,
              address: warehouse.address,
            }}
          />
        </Card>

        <Card>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold">Assigned admin</h3>
              <p className="mt-1 text-sm text-muted">
                Create or change this admin from Users.
              </p>
            </div>
            <StatusBadge tone={activeAdmin ? "ok" : "warn"}>
              {activeAdmin ? "Assigned" : "Unassigned"}
            </StatusBadge>
          </div>

          {activeAdmin ? (
            <div className="mt-5 rounded-2xl bg-mint/70 p-4">
              <p className="font-medium">{activeAdmin.name}</p>
              <p className="text-sm text-muted">{activeAdmin.email}</p>
            </div>
          ) : (
            <p className="mt-5 rounded-2xl bg-[#fff8ec] px-4 py-3 text-sm text-muted">
              No active admin is assigned to this warehouse yet.
            </p>
          )}

          <Link href="/users" className="btn btn-primary mt-5">
            {activeAdmin ? "Open Users" : "Assign admin"}
          </Link>
        </Card>
      </div>
    </AppShell>
  );
}
