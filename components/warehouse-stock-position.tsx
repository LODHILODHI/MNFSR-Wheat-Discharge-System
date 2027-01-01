import { PASSCO_METRICS, type PasscoPositionRow } from "@/components/passco-stock-panels";
import { StatCard } from "@/components/ui";
import { decimalString, formatKgAsMt, kgToMt, toDecimal } from "@/lib/decimal";

type MetricKey = (typeof PASSCO_METRICS)[number][0];

function metricValue(
  row: PasscoPositionRow,
  metric: MetricKey,
  side: "Local" | "Imported" | "Total",
) {
  const key = `${metric}${side}` as keyof PasscoPositionRow;
  return decimalString(row[key]);
}

export function withLiveClosing(
  zone: PasscoPositionRow,
  localKg: { toString(): string } | string | number,
  importedKg: { toString(): string } | string | number,
): PasscoPositionRow {
  const local = kgToMt(localKg.toString());
  const imported = kgToMt(importedKg.toString());
  return {
    ...zone,
    closingLocal: local,
    closingImported: imported,
    closingTotal: local.add(imported).toDecimalPlaces(3),
  };
}

export function WarehouseStockPosition({
  zone,
  localKg,
  importedKg,
  damagedKg,
}: {
  zone: PasscoPositionRow;
  localKg: { toString(): string } | string | number;
  importedKg: { toString(): string } | string | number;
  damagedKg: { toString(): string } | string | number;
}) {
  const position = withLiveClosing(zone, localKg, importedKg);
  const damaged = toDecimal(damagedKg.toString());

  return (
    <div className="space-y-4">
      <div className={`grid gap-3 ${damaged.gt(0) ? "md:grid-cols-2 xl:grid-cols-4" : "md:grid-cols-3"}`}>
        <StatCard label="Local" value={formatKgAsMt(localKg.toString())} tone="green" />
        <StatCard label="Imported" value={formatKgAsMt(importedKg.toString())} tone="teal" />
        <StatCard
          label="Closing"
          value={`${decimalString(position.closingTotal)} MT`}
          tone="deep"
        />
        {damaged.gt(0) ? (
          <StatCard label="Damaged" value={formatKgAsMt(damagedKg.toString())} tone="amber" />
        ) : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <TotalTile label="Opening" value={metricValue(position, "opening", "Total")} tone="bg-[#e8f6ee]" />
        <TotalTile label="Total losses" value={metricValue(position, "totalLosses", "Total")} tone="bg-[#fff4df]" />
        <TotalTile label="Dispatch" value={metricValue(position, "dispatch", "Total")} tone="bg-[#e5f4f8]" />
        <TotalTile label="Closing" value={metricValue(position, "closing", "Total")} tone="bg-[#dff3e7]" />
      </div>

      <div className="table-wrap overflow-x-auto">
        <div className="border-b border-line px-5 py-4">
          <h3 className="font-semibold">Warehouse stock</h3>
          <p className="text-sm text-muted">
            Local, imported, and total figures in metric tons. Stock Out updates Dispatch and reduces Closing. Recovery good wheat updates Opening and Closing. Loss heads stay until Super Admin edits stock figures.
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
                <td className={tone}>{metricValue(position, metric, "Local")}</td>
                <td className={tone}>{metricValue(position, metric, "Imported")}</td>
                <td className={`${tone} font-medium`}>{metricValue(position, metric, "Total")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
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
