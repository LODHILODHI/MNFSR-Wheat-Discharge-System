import Link from "next/link";
import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { CreateWarehouseButton } from "@/components/create-warehouse-button";
import { PasscoCollapsibleZones } from "@/components/passco-collapsible-zones";
import { PasscoReportPicker } from "@/components/passco-report-picker";
import { PASSCO_METRICS, PasscoReportHeader } from "@/components/passco-stock-panels";
import { Tabs } from "@/components/tabs";
import { ButtonLink, EmptyState, PageHeader, StatCard, StatusBadge } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/dal";
import { decimalString, kgToMt, toDecimal } from "@/lib/decimal";
import { currentFiguresFromPassco } from "@/lib/passco-display";
import { buildPasscoCalculationCheck } from "@/lib/passco-check";
import { getLatestPasscoReport, getPasscoStockReport, listPasscoReports, listWarehousesForUser } from "@/lib/queries";

export const instant = false;

function currentTotals(
  balances: Array<{
    wheatType: "LOCAL" | "IMPORTED";
    condition: "GOOD" | "DAMAGED";
    quantityKg: { toString(): string };
  }>,
) {
  return balances.reduce(
    (acc, balance) => {
      const kg = toDecimal(balance.quantityKg.toString());
      acc.totalKg = acc.totalKg.add(kg);
      if (balance.condition === "DAMAGED") {
        acc.damagedKg = acc.damagedKg.add(kg);
      } else if (balance.wheatType === "LOCAL") {
        acc.localKg = acc.localKg.add(kg);
      } else {
        acc.importedKg = acc.importedKg.add(kg);
      }
      return acc;
    },
    {
      localKg: toDecimal(0),
      importedKg: toDecimal(0),
      damagedKg: toDecimal(0),
      totalKg: toDecimal(0),
    },
  );
}

export default async function WarehousesPage(
  props: PageProps<"/warehouses">,
) {
  await io();
  const user = await requireSuperAdmin();
  const searchParams = await props.searchParams;
  const requestedReportId = Array.isArray(searchParams.reportId)
    ? searchParams.reportId[0]
    : searchParams.reportId;
  const [warehouses, passcoReports, latestPassco] = await Promise.all([
    listWarehousesForUser(user),
    listPasscoReports(),
    getLatestPasscoReport(),
  ]);
  const latestByWarehouse = new Map(
    (latestPassco?.zones ?? [])
      .filter((zone) => zone.warehouseId)
      .map((zone) => [zone.warehouseId as string, zone]),
  );
  const selectedReportId =
    requestedReportId && passcoReports.some((item) => item.id === requestedReportId)
      ? requestedReportId
      : passcoReports[0]?.id;
  const report = selectedReportId
    ? await getPasscoStockReport(selectedReportId)
    : await getPasscoStockReport();
  const openCreate = searchParams.create === "1";
  const network = warehouses.reduce(
    (acc, warehouse) => {
      const totals = currentFiguresFromPassco(
        latestByWarehouse.get(warehouse.id),
        currentTotals(warehouse.stockBalances),
      );
      acc.localKg = acc.localKg.add(totals.localKg);
      acc.importedKg = acc.importedKg.add(totals.importedKg);
      acc.damagedKg = acc.damagedKg.add(totals.damagedKg);
      acc.totalKg = acc.totalKg.add(totals.totalKg);
      return acc;
    },
    {
      localKg: toDecimal(0),
      importedKg: toDecimal(0),
      damagedKg: toDecimal(0),
      totalKg: toDecimal(0),
    },
  );

  return (
    <AppShell user={user} title="Warehouses" wide>
      <PageHeader
        eyebrow="Network"
        title="Warehouses"
        description={
          latestPassco
            ? `Current stock follows the latest PASSCO report dated ${latestPassco.stockDate.toISOString().slice(0, 10)}. PASSCO reports stay dated zone positions.`
            : "Current stock is the live wheat on hand. PASSCO reports are dated zone positions."
        }
        actions={<CreateWarehouseButton defaultOpen={openCreate} />}
      />

      {warehouses.length === 0 ? (
        <div className="card">
          <EmptyState>No warehouses yet. Create the first warehouse to begin.</EmptyState>
        </div>
      ) : (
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
              hint: latestPassco
                ? `Local, imported, and total follow the latest PASSCO report dated ${latestPassco.stockDate.toISOString().slice(0, 10)}.`
                : "Real live stock now sitting in each warehouse.",
              content: (
                <div className="space-y-5">
                  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                    <StatCard label="Local good stock" value={`${decimalString(kgToMt(network.localKg))} MT`} tone="green" />
                    <StatCard label="Imported good stock" value={`${decimalString(kgToMt(network.importedKg))} MT`} tone="teal" />
                    <StatCard label="Damaged stock" value={`${decimalString(kgToMt(network.damagedKg))} MT`} tone="amber" />
                    <StatCard label="Total on hand" value={`${decimalString(kgToMt(network.totalKg))} MT`} tone="deep" />
                  </div>
                  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {warehouses.map((warehouse) => {
                      const admin = warehouse.users[0];
                      const totals = currentFiguresFromPassco(
                        latestByWarehouse.get(warehouse.id),
                        currentTotals(warehouse.stockBalances),
                      );
                      return (
                        <Link
                          key={warehouse.id}
                          href={`/warehouses/${warehouse.id}`}
                          className="card block p-5 transition hover:-translate-y-0.5"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="section-kicker">{warehouse.code}</p>
                              <h3 className="mt-1 text-lg font-semibold">{warehouse.name}</h3>
                              <p className="mt-1 text-sm text-muted">
                                {warehouse.district}, {warehouse.province}
                              </p>
                            </div>
                            <StatusBadge tone={warehouse.setupCompletedAt ? "ok" : "warn"}>
                              {warehouse.setupCompletedAt ? "Setup done" : "Pending"}
                            </StatusBadge>
                          </div>
                          <div className="mt-4 grid grid-cols-3 gap-2 text-sm">
                            <div className="rounded-xl bg-mint/70 px-3 py-2">
                              <p className="text-xs text-muted">Local</p>
                              <p className="font-semibold">{decimalString(kgToMt(totals.localKg))}</p>
                            </div>
                            <div className="rounded-xl bg-mint/70 px-3 py-2">
                              <p className="text-xs text-muted">Imported</p>
                              <p className="font-semibold">{decimalString(kgToMt(totals.importedKg))}</p>
                            </div>
                            <div className="rounded-xl bg-mint/70 px-3 py-2">
                              <p className="text-xs text-muted">Total MT</p>
                              <p className="font-semibold">{decimalString(kgToMt(totals.totalKg))}</p>
                            </div>
                          </div>
                          <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-[#f8fbf9] px-4 py-3 text-sm">
                            <span className="text-muted">Admin</span>
                            {admin ? (
                              <span className="font-medium">{admin.name}</span>
                            ) : (
                              <StatusBadge tone="warn">Unassigned</StatusBadge>
                            )}
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ),
            },
            {
              id: "passco",
              label: "PASSCO report",
              hint: "Choose a dated PASSCO report. Open a zone to see its heads and how the figures were calculated.",
              content: report ? (
                <div className="space-y-5">
                  <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
                    <PasscoReportPicker
                      currentId={report.id}
                      hrefPattern="/warehouses?tab=passco&reportId=:id"
                      reports={passcoReports.map((item) => ({
                        id: item.id,
                        label: `${item.stockDate.toISOString().slice(0, 10)} · ${item.source}`,
                      }))}
                    />
                    <ButtonLink href={`/passco/${report.id}`}>Manage this report</ButtonLink>
                  </div>
                  <PasscoReportHeader report={report} />
                  <PasscoCollapsibleZones
                    grandTotal={{
                      openingTotal: decimalString(report.openingTotal),
                      totalLossesTotal: decimalString(report.totalLossesTotal),
                      dispatchTotal: decimalString(report.dispatchTotal),
                      closingTotal: decimalString(report.closingTotal),
                    }}
                    zones={report.zones.map((zone) => ({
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
                </div>
              ) : (
                <div className="card">
                  <EmptyState>No PASSCO report is stored yet.</EmptyState>
                </div>
              ),
            },
          ]}
        />
      )}
    </AppShell>
  );
}
