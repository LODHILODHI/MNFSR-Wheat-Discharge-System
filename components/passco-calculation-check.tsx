import type { PasscoCalculationCheckData, PasscoCheckLine } from "@/lib/passco-check";

export function PasscoCalculationCheck({
  title,
  check,
}: {
  title: string;
  check: PasscoCalculationCheckData;
}) {
  return (
    <div className="table-wrap overflow-x-auto">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
        <div>
          <h3 className="font-semibold">{title}</h3>
          <p className="text-sm text-muted">
            This zone was recalculated from the PASSCO formulas and compared with the stored report.
          </p>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-xs font-semibold ${
            check.allMatch ? "bg-[#dff3e7] text-[#0c3a2d]" : "bg-[#fdecea] text-[#9b2c2c]"
          }`}
        >
          {check.allMatch ? "All figures match" : "Mismatch found"}
        </span>
      </div>

      <div className="grid gap-0 lg:grid-cols-2">
        <CheckBlock
          title="Total losses"
          formula="Shortage / theft + Damaged PCSIR unfit + Damaged flood + Deteriorated"
          lines={check.losses}
        />
        <CheckBlock
          title="Closing"
          formula="Opening − Total losses − Dispatch"
          lines={check.closing}
        />
      </div>
    </div>
  );
}

function CheckBlock({
  title,
  formula,
  lines,
}: {
  title: string;
  formula: string;
  lines: PasscoCheckLine[];
}) {
  return (
    <div className="border-t border-line px-5 py-4 lg:border-t-0 lg:odd:border-r">
      <p className="text-[11px] font-semibold tracking-[0.08em] text-muted uppercase">{title}</p>
      <p className="mt-1 text-sm text-muted">{formula}</p>
      <div className="mt-3 space-y-2">
        {lines.map((line) => (
          <div key={line.side} className="rounded-xl bg-[#f7fcf8] px-3 py-2">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-semibold tracking-[0.08em] text-muted uppercase">{line.side}</p>
              <p className={`text-xs font-semibold ${line.matches ? "text-brand-mid" : "text-danger"}`}>
                {line.matches ? "Matches" : "Does not match"}
              </p>
            </div>
            <p className="mt-1 font-mono text-sm text-brand">
              {line.expression} = {line.calculated}
            </p>
            <p className="mt-0.5 text-xs text-muted">Report: {line.reported}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
