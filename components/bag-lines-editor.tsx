"use client";

import { formatPreviewKg, previewLineKg } from "@/lib/stock-format";

export type BagLineDraft = {
  bagWeightKg: string;
  numberOfBags: string;
  condition?: "GOOD" | "DAMAGED";
};

export function BagLinesEditor({
  lines,
  onChange,
  showCondition = false,
  namePrefix,
}: {
  lines: BagLineDraft[];
  onChange: (lines: BagLineDraft[]) => void;
  showCondition?: boolean;
  namePrefix: string;
}) {
  function update(index: number, patch: Partial<BagLineDraft>) {
    onChange(lines.map((line, i) => (i === index ? { ...line, ...patch } : line)));
  }

  const totalKg = lines.reduce(
    (sum, line) => sum + previewLineKg(line.bagWeightKg, line.numberOfBags),
    0,
  );
  const totalBags = lines.reduce((sum, line) => {
    const bags = Number(line.numberOfBags);
    return sum + (Number.isFinite(bags) ? bags : 0);
  }, 0);

  return (
    <div className="space-y-3">
      {lines.map((line, index) => (
        <div
          key={`${namePrefix}-${index}`}
          className="grid gap-3 rounded-2xl border border-line bg-[#f7fbf8] p-4 md:grid-cols-[1fr_1fr_1fr_auto]"
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-muted">
              Bag weight (kg)
            </label>
            <input
              className="field"
              inputMode="decimal"
              value={line.bagWeightKg}
              onChange={(event) => update(index, { bagWeightKg: event.target.value })}
              placeholder="e.g. 50"
              aria-label="Bag weight in kg"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted">
              Number of bags
            </label>
            <input
              className="field"
              inputMode="numeric"
              value={line.numberOfBags}
              onChange={(event) => update(index, { numberOfBags: event.target.value })}
              placeholder="e.g. 100"
              aria-label="Number of bags"
            />
          </div>
          {showCondition ? (
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">
                Condition
              </label>
              <select
                className="field"
                value={line.condition ?? "GOOD"}
                onChange={(event) =>
                  update(index, {
                    condition: event.target.value as "GOOD" | "DAMAGED",
                  })
                }
              >
                <option value="GOOD">Good</option>
                <option value="DAMAGED">Damaged</option>
              </select>
            </div>
          ) : (
            <div className="flex items-end text-sm text-muted">
              Line total {formatPreviewKg(previewLineKg(line.bagWeightKg, line.numberOfBags))}
            </div>
          )}
          <div className="flex items-end">
            <button
              type="button"
              className="btn btn-secondary h-11 px-4"
              onClick={() => onChange(lines.filter((_, i) => i !== index))}
              disabled={lines.length === 1 && !showCondition}
            >
              Remove
            </button>
          </div>
        </div>
      ))}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() =>
            onChange([
              ...lines,
              {
                bagWeightKg: "",
                numberOfBags: "",
                condition: showCondition ? "GOOD" : undefined,
              },
            ])
          }
        >
          Add bag line
        </button>
        <p className="text-sm text-muted">
          {totalBags} bags · {formatPreviewKg(totalKg)}
        </p>
      </div>
    </div>
  );
}
