import Link from "next/link";
import type { StockBalance, StockLedger } from "../generated/prisma/client";
import { StatCard } from "@/components/ui";
import { formatKarachiDateTime } from "@/lib/datetime";
import { decimalString, formatKg, formatKgAsMt, toDecimal } from "@/lib/decimal";

type LedgerRow = StockLedger & { user: { name: string } };

export function StockSummaryCards({
  localKg,
  importedKg,
  damagedKg,
}: {
  localKg: { toString(): string } | string | number;
  importedKg: { toString(): string } | string | number;
  damagedKg: { toString(): string } | string | number;
}) {
  const damaged = toDecimal(damagedKg.toString());
  const total = toDecimal(localKg.toString())
    .add(toDecimal(importedKg.toString()))
    .add(damaged);

  return (
    <div className={`grid gap-3 ${damaged.gt(0) ? "md:grid-cols-2 xl:grid-cols-4" : "md:grid-cols-3"}`}>
      <StatCard label="Local" value={formatKgAsMt(localKg.toString())} tone="green" />
      <StatCard label="Imported" value={formatKgAsMt(importedKg.toString())} tone="teal" />
      <StatCard label="Closing" value={formatKgAsMt(total)} tone="deep" />
      {damaged.gt(0) ? (
        <StatCard label="Damaged" value={formatKgAsMt(damagedKg.toString())} tone="amber" />
      ) : null}
    </div>
  );
}

export function StockBalanceTable({ balances }: { balances: StockBalance[] }) {
  return (
    <div className="table-wrap overflow-x-auto">
      <div className="border-b border-line px-5 py-4">
        <h3 className="font-semibold">Stock balances</h3>
        <p className="text-sm text-muted">
          Live bag balances tracked by wheat type, bag weight, and condition.
        </p>
      </div>
      <table className="data-table">
        <thead>
          <tr>
            <th>Type</th>
            <th>Condition</th>
            <th>Bag weight</th>
            <th>Bags</th>
            <th>Quantity</th>
          </tr>
        </thead>
        <tbody>
          {balances.length === 0 ? (
            <tr>
              <td colSpan={5} className="py-12 text-center text-muted">
                No stock recorded yet.
              </td>
            </tr>
          ) : (
            balances.map((balance) => (
              <tr key={balance.id}>
                <td>{balance.wheatType === "LOCAL" ? "Local" : "Imported"}</td>
                <td>{balance.condition === "GOOD" ? "Good" : "Damaged"}</td>
                <td>{decimalString(balance.bagWeightKg)} kg</td>
                <td>{balance.bags}</td>
                <td>{formatKg(balance.quantityKg)}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export function StockLedgerTable({ entries }: { entries: LedgerRow[] }) {
  return (
    <div className="table-wrap overflow-x-auto">
      <div className="border-b border-line px-5 py-4">
        <h3 className="font-semibold">Recent stock ledger</h3>
      </div>
      <table className="data-table">
        <thead>
          <tr>
            <th>Time</th>
            <th>Source</th>
            <th>Type</th>
            <th>Change</th>
            <th>User</th>
          </tr>
        </thead>
        <tbody>
          {entries.length === 0 ? (
            <tr>
              <td colSpan={5} className="py-10 text-center text-muted">
                No stock movement yet.
              </td>
            </tr>
          ) : (
            entries.map((entry) => (
              <tr key={entry.id}>
                <td>{formatKarachiDateTime(entry.createdAt)}</td>
                <td>{entry.sourceType.replaceAll("_", " ")}</td>
                <td>
                  {entry.wheatType === "LOCAL" ? "Local" : "Imported"} ·{" "}
                  {entry.condition === "GOOD" ? "Good" : "Damaged"}
                </td>
                <td>
                  {entry.kgDelta.gt(0) ? "+" : ""}
                  {formatKgAsMt(entry.kgDelta)}
                </td>
                <td>{entry.user.name}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export function SetupCallout({
  href,
  warehouseName,
}: {
  href: string;
  warehouseName: string;
}) {
  return (
    <div className="card border-accent/30 p-6">
      <p className="text-xs font-semibold tracking-[0.16em] text-accent uppercase">
        Action needed
      </p>
      <h3 className="mt-2 text-lg font-semibold">Warehouse setup pending</h3>
      <p className="mt-1 max-w-2xl text-sm leading-6 text-muted">
        {warehouseName} cannot receive Stock In or other transactions until
        capacity, in-charge details, and opening stock are submitted once.
      </p>
      <Link href={href} className="btn btn-primary mt-4">
        Complete setup
      </Link>
    </div>
  );
}
