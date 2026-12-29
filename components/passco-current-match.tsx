import { decimalString } from "@/lib/decimal";

function MatchRow({
  label,
  current,
  passco,
}: {
  label: string;
  current: string;
  passco: string | null;
}) {
  const matches = Boolean(passco) && current === passco;

  return (
    <tr>
      <td className="font-medium">{label}</td>
      <td>{current} MT</td>
      <td>{passco ? `${passco} MT` : "—"}</td>
      <td>
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
            matches ? "bg-[#dff3e7] text-[#0c3a2d]" : "bg-[#fdecea] text-[#9b2c2c]"
          }`}
        >
          {matches ? "Match" : "Mismatch"}
        </span>
      </td>
    </tr>
  );
}

export function PasscoCurrentMatch({
  stockDate,
  currentLocalMt,
  currentImportedMt,
  currentTotalMt,
  closingLocal,
  closingImported,
  closingTotal,
}: {
  stockDate: string;
  currentLocalMt: string;
  currentImportedMt: string;
  currentTotalMt: string;
  closingLocal: string | null;
  closingImported: string | null;
  closingTotal: string | null;
}) {
  return (
    <div className="table-wrap overflow-x-auto">
      <div className="border-b border-line px-5 py-4">
        <h3 className="font-semibold">Current vs PASSCO</h3>
        <p className="text-sm text-muted">
          Live current stock is compared with the selected {stockDate} PASSCO closing.
          Current stock itself stays the live warehouse balance.
        </p>
      </div>
      <table className="data-table">
        <thead>
          <tr>
            <th>Head</th>
            <th>Current</th>
            <th>PASSCO closing</th>
            <th>Result</th>
          </tr>
        </thead>
        <tbody>
          <MatchRow label="Local" current={currentLocalMt} passco={closingLocal} />
          <MatchRow label="Imported" current={currentImportedMt} passco={closingImported} />
          <MatchRow label="Total" current={currentTotalMt} passco={closingTotal} />
        </tbody>
      </table>
    </div>
  );
}

export function passcoMatchValues(zone: {
  closingLocal: { toString(): string };
  closingImported: { toString(): string };
  closingTotal: { toString(): string };
} | null) {
  return {
    closingLocal: zone ? decimalString(zone.closingLocal.toString()) : null,
    closingImported: zone ? decimalString(zone.closingImported.toString()) : null,
    closingTotal: zone ? decimalString(zone.closingTotal.toString()) : null,
  };
}
