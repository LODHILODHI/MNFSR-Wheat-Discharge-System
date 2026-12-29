import { redirect } from "next/navigation";
import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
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
import { requireAppUser } from "@/lib/dal";
import { currentFiguresFromPassco, remainingCapacityKg } from "@/lib/passco-display";
import {
  getPasscoZoneForUser,
  getWarehouseForUser,
  getWarehouseStockOverview,
  listPasscoReports,
} from "@/lib/queries";

export const instant = false;

export default async function MyWarehousePage(props: PageProps<"/warehouse">) {
  await io();
  const user = await requireAppUser();

  if (user.role === "SUPER_ADMIN") {
    redirect("/warehouses");
  }

  if (!user.warehouseId) {
    return (
      <AppShell user={user} title="My warehouse">
        <Card>
          <p className="text-sm text-muted">
            This admin account is not assigned to a warehouse.
          </p>
        </Card>
      </AppShell>
    );
  }

  const warehouse = await getWarehouseForUser(user, user.warehouseId);

  if (!warehouse) {
    return (
      <AppShell user={user} title="My warehouse">
        <Card>
          <p className="text-sm text-muted">Warehouse not found.</p>
        </Card>
      </AppShell>
    );
  }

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
    <AppShell user={user} title="My warehouse" wide>
      <PageHeader
        eyebrow={warehouse.code}
        title={warehouse.name}
        description={`${warehouse.district}, ${warehouse.province}`}
      />

      <Card>
        <div className="mb-5 flex items-center justify-between gap-3">
          <h3 className="text-lg font-semibold">Warehouse profile</h3>
          <StatusBadge tone={warehouse.setupCompletedAt ? "ok" : "warn"}>
            {warehouse.setupCompletedAt ? "Setup completed" : "Setup pending"}
          </StatusBadge>
        </div>
        <dl className="grid gap-4 md:grid-cols-2">
          <Item label="Province" value={warehouse.province} />
          <Item label="District" value={warehouse.district} />
          <Item label="Address" value={warehouse.address} />
          <Item label="In-charge" value={warehouse.inChargeName ?? "—"} />
          <Item label="In-charge phone" value={warehouse.inChargePhone ?? "—"} />
        </dl>
      </Card>

      {!warehouse.setupCompletedAt ? (
        <div className="mt-6">
          <SetupCallout href="/warehouse/setup" warehouseName={warehouse.name} />
        </div>
      ) : (
        <div className="mt-6">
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
                        hrefPattern="/warehouse?tab=current&reportId=:id"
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
                hint: "Choose a dated PASSCO report for your warehouse.",
                content: (
                  <div className="space-y-4">
                    {passcoReports.length > 0 ? (
                      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
                        <PasscoReportPicker
                          currentId={selectedReportId ?? ""}
                          hrefPattern="/warehouse?tab=passco&reportId=:id"
                          reports={reportOptions}
                        />
                        {selectedReportId ? (
                          <ButtonLink href={`/passco/${selectedReportId}/warehouse`}>
                            {passcoZone ? "Edit my figures" : "Add my figures"}
                          </ButtonLink>
                        ) : null}
                      </div>
                    ) : null}
                    {passcoZone ? (
                      <PasscoWarehousePosition report={passcoZone.report} zone={passcoZone} />
                    ) : (
                      <Card>
                        <p className="text-sm text-muted">
                          Your warehouse is not on the selected PASSCO report yet.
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
    </AppShell>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-mint/60 px-4 py-3">
      <dt className="text-xs font-medium tracking-wide text-muted uppercase">{label}</dt>
      <dd className="mt-1 font-medium">{value}</dd>
    </div>
  );
}
