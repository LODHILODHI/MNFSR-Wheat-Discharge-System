import { Fragment } from "react";
import { PasscoCalculationCheck } from "@/components/passco-calculation-check";
import { decimalString } from "@/lib/decimal";
import { buildPasscoCalculationCheck } from "@/lib/passco-check";
import type { Prisma } from "@/generated/prisma/client";

export const PASSCO_METRICS = [
  ["opening", "Opening", "tone-opening"],
  ["shortageTheft", "Shortage / theft", "tone-shortage"],
  ["damagedPcsirUnfit", "Damaged PCSIR unfit", "tone-pcsir"],
  ["damagedFlood", "Damaged flood", "tone-flood"],
  ["deteriorated", "Deteriorated", "tone-deteriorated"],
  ["totalLosses", "Total losses", "tone-losses"],
  ["dispatch", "Dispatch", "tone-dispatch"],
  ["closing", "Closing", "tone-closing"],
] as const;

type MetricKey = (typeof PASSCO_METRICS)[number][0];

export type PasscoPositionRow = {
  openingLocal: Prisma.Decimal;
  openingImported: Prisma.Decimal;
  openingTotal: Prisma.Decimal;
  shortageTheftLocal: Prisma.Decimal;
  shortageTheftImported: Prisma.Decimal;
  shortageTheftTotal: Prisma.Decimal;
  damagedPcsirUnfitLocal: Prisma.Decimal;
  damagedPcsirUnfitImported: Prisma.Decimal;
  damagedPcsirUnfitTotal: Prisma.Decimal;
  damagedFloodLocal: Prisma.Decimal;
  damagedFloodImported: Prisma.Decimal;
  damagedFloodTotal: Prisma.Decimal;
  deterioratedLocal: Prisma.Decimal;
  deterioratedImported: Prisma.Decimal;
  deterioratedTotal: Prisma.Decimal;
  totalLossesLocal: Prisma.Decimal;
  totalLossesImported: Prisma.Decimal;
  totalLossesTotal: Prisma.Decimal;
  dispatchLocal: Prisma.Decimal;
  dispatchImported: Prisma.Decimal;
  dispatchTotal: Prisma.Decimal;
  closingLocal: Prisma.Decimal;
  closingImported: Prisma.Decimal;
  closingTotal: Prisma.Decimal;
};

type PasscoReportHeaderData = {
  source: string;
  stockDate: Date;
  openingCarriedFrom: Date;
  unit: string;
  totalLossesFormula: string;
  closingFormula: string;
};

function metricValue(
  row: PasscoPositionRow,
  metric: MetricKey,
  side: "Local" | "Imported" | "Total",
) {
  const key = `${metric}${side}` as keyof PasscoPositionRow;
  return decimalString(row[key]);
}

function formatDate(value: Date) {
  return value.toISOString().slice(0, 10);
}

export function PasscoReportHeader({ report }: { report: PasscoReportHeaderData }) {
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetaCard
          label="Source"
          value={report.source}
          tone="bg-[#e8f6ee]"
        />
        <MetaCard
          label="Stock date"
          value={formatDate(report.stockDate)}
          tone="bg-[#e5f4f8]"
        />
        <MetaCard
          label="Opening from"
          value={formatDate(report.openingCarriedFrom)}
          tone="bg-[#fff4df]"
        />
        <MetaCard
          label="Unit"
          value="Metric ton"
          tone="bg-[#eef6f1]"
        />
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <FormulaCard
          title="Total losses"
          parts={["Shortage / theft", "Damaged PCSIR unfit", "Damaged flood", "Deteriorated"]}
          tone="bg-[#fff8ec]"
        />
        <FormulaCard
          title="Closing"
          parts={["Opening", "Total losses", "Dispatch"]}
          operators={["−", "−"]}
          tone="bg-[#eef8f2]"
        />
      </div>
    </div>
  );
}

function MetaCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: string;
}) {
  return (
    <div className={`rounded-2xl border border-[#d5e3da] px-4 py-3 ${tone}`}>
      <p className="text-[11px] font-semibold tracking-[0.08em] text-muted uppercase">{label}</p>
      <p className="mt-1 text-sm font-semibold leading-5 text-brand">{value}</p>
    </div>
  );
}

function FormulaCard({
  title,
  parts,
  operators,
  tone,
}: {
  title: string;
  parts: string[];
  operators?: string[];
  tone: string;
}) {
  return (
    <div className={`rounded-2xl border border-[#d5e3da] px-4 py-3 ${tone}`}>
      <p className="text-[11px] font-semibold tracking-[0.08em] text-muted uppercase">{title}</p>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {parts.map((part, index) => (
          <Fragment key={part}>
            {index > 0 ? (
              <span className="text-xs font-semibold text-muted">
                {operators?.[index - 1] ?? "+"}
              </span>
            ) : null}
            <span className="rounded-full bg-white/80 px-2.5 py-1 text-xs font-medium text-brand">
              {part}
            </span>
          </Fragment>
        ))}
      </div>
    </div>
  );
}

export function PasscoWarehousePosition({
  report,
  zone,
}: {
  report: PasscoReportHeaderData;
  zone: PasscoPositionRow & { srNo: number; zone: string };
}) {
  return (
    <div className="space-y-4">
      <PasscoReportHeader report={report} />

      <PasscoSummaryTiles zone={zone} />

      <div className="table-wrap overflow-x-auto">
        <div className="border-b border-line px-5 py-4">
          <h3 className="font-semibold">Zone position</h3>
          <p className="text-sm text-muted">
            Local, imported, and total for every PASSCO head. Figures are in metric tons.
          </p>
        </div>
        <table className="data-table">
          <thead>
            <tr>
              <th>Head</th>
              <th>Local</th>
              <th>Imported</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {PASSCO_METRICS.map(([metric, label, tone]) => (
              <tr key={metric}>
                <td className={`${tone} font-medium`}>{label}</td>
                <td className={tone}>{metricValue(zone, metric, "Local")}</td>
                <td className={tone}>{metricValue(zone, metric, "Imported")}</td>
                <td className={`${tone} font-medium`}>{metricValue(zone, metric, "Total")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <PasscoCalculationCheck
        title={`${zone.zone} calculation`}
        check={buildPasscoCalculationCheck(zone)}
      />
    </div>
  );
}

export function PasscoSummaryTiles({ zone }: { zone: PasscoPositionRow }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <TotalTile label="Opening" value={metricValue(zone, "opening", "Total")} tone="bg-[#e8f6ee]" />
      <TotalTile label="Total losses" value={metricValue(zone, "totalLosses", "Total")} tone="bg-[#fff4df]" />
      <TotalTile label="Dispatch" value={metricValue(zone, "dispatch", "Total")} tone="bg-[#e5f4f8]" />
      <TotalTile label="Closing" value={metricValue(zone, "closing", "Total")} tone="bg-[#dff3e7]" />
    </div>
  );
}

function TotalTile({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: string;
}) {
  return (
    <div className={`rounded-2xl px-4 py-3 ${tone}`}>
      <p className="text-xs font-semibold tracking-[0.08em] text-muted uppercase">{label}</p>
      <p className="mt-1 text-xl font-semibold text-brand">{value} MT</p>
    </div>
  );
}
