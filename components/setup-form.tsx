"use client";

import { useMemo, useState } from "react";
import { useActionState } from "react";
import { completeWarehouseSetupAction } from "@/app/actions/setup";
import { BagLinesEditor, type BagLineDraft } from "@/components/bag-lines-editor";
import { SubmitButton } from "@/components/submit-button";
import { SectionTitle } from "@/components/ui";
import { formatPreviewKg, formatPreviewMt, previewLineKg } from "@/lib/stock-format";

const emptyLine = (): BagLineDraft => ({
  bagWeightKg: "",
  numberOfBags: "",
  condition: "GOOD",
});

function filledLines(
  wheatType: "LOCAL" | "IMPORTED",
  lines: BagLineDraft[],
) {
  return lines
    .filter((line) => line.bagWeightKg.trim() || line.numberOfBags.trim())
    .map((line) => ({
      wheatType,
      bagWeightKg: line.bagWeightKg.trim(),
      numberOfBags: line.numberOfBags.trim(),
      condition: line.condition ?? "GOOD",
    }));
}

export function SetupForm({ warehouseId }: { warehouseId: string }) {
  const [state, action] = useActionState(completeWarehouseSetupAction, undefined);
  const [localLines, setLocalLines] = useState<BagLineDraft[]>([emptyLine()]);
  const [importedLines, setImportedLines] = useState<BagLineDraft[]>([emptyLine()]);

  const openingLines = useMemo(
    () => [...filledLines("LOCAL", localLines), ...filledLines("IMPORTED", importedLines)],
    [localLines, importedLines],
  );

  const openingKg = openingLines.reduce(
    (sum, line) => sum + previewLineKg(line.bagWeightKg, String(line.numberOfBags)),
    0,
  );

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="warehouseId" value={warehouseId} />
      <input type="hidden" name="openingLines" value={JSON.stringify(openingLines)} />

      <section className="rounded-2xl border border-line bg-[#f8fbf9] p-5">
        <SectionTitle
          step="Step 1"
          title="Warehouse details"
          description="Capacity and the person in charge of this warehouse."
        />
        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <label htmlFor="capacityMt" className="mb-1 block text-sm font-medium">
              Capacity (MT)
            </label>
            <input
              id="capacityMt"
              name="capacityMt"
              className="field"
              inputMode="decimal"
              placeholder="e.g. 2500"
              required
            />
            {state?.errors?.capacityMt ? (
              <p className="mt-1 text-sm text-danger">{state.errors.capacityMt[0]}</p>
            ) : null}
          </div>
          <div>
            <label htmlFor="inChargeName" className="mb-1 block text-sm font-medium">
              In-charge name
            </label>
            <input id="inChargeName" name="inChargeName" className="field" required />
            {state?.errors?.inChargeName ? (
              <p className="mt-1 text-sm text-danger">{state.errors.inChargeName[0]}</p>
            ) : null}
          </div>
          <div>
            <label htmlFor="inChargePhone" className="mb-1 block text-sm font-medium">
              In-charge phone
            </label>
            <input
              id="inChargePhone"
              name="inChargePhone"
              className="field"
              placeholder="03001234567"
              required
            />
            {state?.errors?.inChargePhone ? (
              <p className="mt-1 text-sm text-danger">{state.errors.inChargePhone[0]}</p>
            ) : null}
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-white p-5">
        <SectionTitle
          step="Step 2"
          title="Local wheat opening stock"
          description="Leave lines blank if this warehouse has no local wheat yet."
        />
        <BagLinesEditor
          namePrefix="local"
          lines={localLines}
          onChange={setLocalLines}
          showCondition
        />
      </section>

      <section className="rounded-2xl border border-line bg-white p-5">
        <SectionTitle
          step="Step 3"
          title="Imported wheat opening stock"
          description="Local and imported wheat are stored separately."
        />
        <BagLinesEditor
          namePrefix="imported"
          lines={importedLines}
          onChange={setImportedLines}
          showCondition
        />
      </section>

      <section className="rounded-2xl border border-line bg-[#f8fbf9] p-5">
        <SectionTitle
          step="Step 4"
          title="Confirm opening figures"
          description="After submit, warehouse setup is locked."
        />
        <div className="mb-4 rounded-2xl bg-mint px-4 py-3 text-sm">
          Opening stock total: <span className="font-semibold">{formatPreviewKg(openingKg)}</span>
          {" · "}
          {formatPreviewMt(openingKg)}. Totals are recalculated on the server.
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="confirmLocked" value="yes" className="mt-1" required />
          <span>
            I confirm these opening figures are correct. After submit, warehouse
            setup is locked and cannot be edited by the warehouse admin.
          </span>
        </label>
        {state?.errors?.confirmLocked ? (
          <p className="mt-2 text-sm text-danger">{state.errors.confirmLocked[0]}</p>
        ) : null}
        {state?.errors?.openingLines ? (
          <p className="mt-2 text-sm text-danger">{state.errors.openingLines[0]}</p>
        ) : null}
        {state?.message ? (
          <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-danger">
            {state.message}
          </p>
        ) : null}
        <div className="mt-5 max-w-xs">
          <SubmitButton pendingLabel="Saving setup...">Submit warehouse setup</SubmitButton>
        </div>
      </section>
    </form>
  );
}
