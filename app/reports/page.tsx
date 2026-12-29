import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { AutoSubmitSelect } from "@/components/auto-submit-select";
import { ReportPreview } from "@/components/report-preview";
import { ButtonLink, Card, PageHeader } from "@/components/ui";
import { requireAppUser } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import {
  availableReports,
  buildReport,
  parseReportFilters,
  reportQuery,
} from "@/lib/reports";

export const instant = false;

export default async function ReportsPage(props: PageProps<"/reports">) {
  await io();
  const user = await requireAppUser();

  if (user.role === "ADMIN" && !user.warehouseId) {
    return (
      <AppShell user={user} title="Reports">
        <Card>
          <p className="text-sm text-muted">This admin account is not assigned to a warehouse.</p>
        </Card>
      </AppShell>
    );
  }

  const searchParams = await props.searchParams;
  const filters = parseReportFilters(user, searchParams);
  const [report, warehouses, passcoReports] = await Promise.all([
    buildReport(user, filters),
    user.role === "SUPER_ADMIN"
      ? prisma.warehouse.findMany({
          orderBy: { name: "asc" },
          select: { id: true, code: true, name: true },
        })
      : Promise.resolve([]),
    prisma.passcoStockReport.findMany({
      orderBy: { stockDate: "desc" },
      select: { id: true, stockDate: true, source: true },
    }),
  ]);
  const selectedPasscoReportId = filters.reportId ?? passcoReports[0]?.id ?? "";
  const query = reportQuery(filters);

  return (
    <AppShell user={user} title="Reports" wide>
      <PageHeader
        eyebrow="Reporting"
        title="Reports"
        description={
          user.role === "SUPER_ADMIN"
            ? "Build a report for every warehouse, then download or print it."
            : "Build a report for your zone and warehouse, then download or print it."
        }
        actions={
          <>
            <ButtonLink href={`/api/reports/export?${query}&format=csv`} variant="secondary">
              Download CSV
            </ButtonLink>
            <ButtonLink href={`/api/reports/export?${query}&format=xls`} variant="secondary">
              Download Excel
            </ButtonLink>
            <ButtonLink href={`/reports/print?${query}`}>Print</ButtonLink>
          </>
        }
      />

      <div className="mb-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {availableReports(user).map((option) => {
          const selected = option.type === filters.type;
          return (
            <a
              key={option.type}
              href={`/reports?${reportQuery({ ...filters, type: option.type })}`}
              className={`rounded-2xl border px-4 py-3 ${
                selected
                  ? "border-brand bg-brand text-white"
                  : "border-[#d5e3da] bg-white hover:bg-mint/50"
              }`}
            >
              <p className="font-semibold">{option.label}</p>
              <p className={`mt-1 text-xs leading-5 ${selected ? "text-white/80" : "text-muted"}`}>
                {option.description}
              </p>
            </a>
          );
        })}
      </div>

      <form className="card mb-5 grid gap-3 p-5 md:grid-cols-2 xl:grid-cols-6" method="get">
        <input type="hidden" name="type" value={filters.type} />
        {filters.type === "passco" || filters.type === "match" || filters.type === "full" ? (
          <label className="text-sm">
            <span className="mb-1 block text-xs font-semibold tracking-[0.08em] text-muted uppercase">
              PASSCO report
            </span>
            <AutoSubmitSelect name="reportId" defaultValue={selectedPasscoReportId}>
              {passcoReports.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.stockDate.toISOString().slice(0, 10)} · {item.source}
                </option>
              ))}
            </AutoSubmitSelect>
          </label>
        ) : null}
        {user.role === "SUPER_ADMIN" ? (
          <label className="text-sm">
            <span className="mb-1 block text-xs font-semibold tracking-[0.08em] text-muted uppercase">
              Warehouse
            </span>
            <select className="field" name="warehouseId" defaultValue={filters.warehouseId ?? ""}>
              <option value="">All warehouses</option>
              {warehouses.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.code} · {warehouse.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <div className="text-sm">
            <p className="mb-1 text-xs font-semibold tracking-[0.08em] text-muted uppercase">Warehouse</p>
            <p className="rounded-2xl bg-mint/70 px-4 py-3 font-medium">
              {user.warehouseCode} · {user.warehouseName}
            </p>
          </div>
        )}
        <label className="text-sm">
          <span className="mb-1 block text-xs font-semibold tracking-[0.08em] text-muted uppercase">From</span>
          <input className="field" type="date" name="from" defaultValue={filters.from} />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-xs font-semibold tracking-[0.08em] text-muted uppercase">To</span>
          <input className="field" type="date" name="to" defaultValue={filters.to} />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-xs font-semibold tracking-[0.08em] text-muted uppercase">Wheat type</span>
          <select className="field" name="wheatType" defaultValue={filters.wheatType}>
            <option value="">All</option>
            <option value="LOCAL">Local</option>
            <option value="IMPORTED">Imported</option>
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-xs font-semibold tracking-[0.08em] text-muted uppercase">Condition</span>
          <select className="field" name="condition" defaultValue={filters.condition}>
            <option value="">All</option>
            <option value="GOOD">Good</option>
            <option value="DAMAGED">Damaged</option>
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-xs font-semibold tracking-[0.08em] text-muted uppercase">Status</span>
          <select className="field" name="status" defaultValue={filters.status}>
            <option value="">All</option>
            <option value="ACTIVE">Active</option>
            <option value="VOIDED">Voided</option>
          </select>
        </label>
        <div className="flex items-end">
          <button type="submit" className="btn btn-primary w-full">
            Apply filters
          </button>
        </div>
      </form>

      <div className="mb-5 grid gap-3 md:grid-cols-3">
        <Card>
          <p className="text-xs font-semibold tracking-[0.08em] text-muted uppercase">Report</p>
          <p className="mt-1 font-semibold">{report.title}</p>
          <p className="mt-1 text-sm text-muted">{report.description}</p>
        </Card>
        <Card>
          <p className="text-xs font-semibold tracking-[0.08em] text-muted uppercase">Scope</p>
          <p className="mt-1 font-semibold">{report.scopeLabel}</p>
        </Card>
        <Card>
          <p className="text-xs font-semibold tracking-[0.08em] text-muted uppercase">Generated</p>
          <p className="mt-1 font-semibold">{report.generatedAt}</p>
        </Card>
      </div>

      <ReportPreview report={report} />
    </AppShell>
  );
}
