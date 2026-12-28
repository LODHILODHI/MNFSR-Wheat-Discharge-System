"use client";

import { useMemo, useState } from "react";
import { useActionState } from "react";
import { createStockInAction } from "@/app/actions/stock-in";
import { BagLinesEditor, type BagLineDraft } from "@/components/bag-lines-editor";
import { SubmitButton } from "@/components/submit-button";
import { SectionTitle } from "@/components/ui";
import { formatPreviewKg, formatPreviewMt, previewLineKg } from "@/lib/stock-format";

export function StockInForm({
  warehouses,
  today,
}: {
  warehouses: Array<{ id: string; name: string; code: string }>;
  today: string;
}) {
  const [state, action] = useActionState(createStockInAction, undefined);
  const [lines, setLines] = useState<BagLineDraft[]>([
    { bagWeightKg: "", numberOfBags: "" },
  ]);

  const payload = useMemo(
    () =>
      lines
        .filter((line) => line.bagWeightKg.trim() || line.numberOfBags.trim())
        .map((line) => ({
          bagWeightKg: line.bagWeightKg.trim(),
          numberOfBags: line.numberOfBags.trim(),
        })),
    [lines],
  );

  const totalKg = payload.reduce(
    (sum, line) => sum + previewLineKg(line.bagWeightKg, String(line.numberOfBags)),
    0,
  );

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="lines" value={JSON.stringify(payload)} />

      <section className="card p-6">
        <SectionTitle
          step="Step 1"
          title="Receipt details"
          description="Warehouse, wheat type, reference, and date."
        />
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <label htmlFor="warehouseId" className="mb-1 block text-sm font-medium">
            Warehouse
          </label>
          <select id="warehouseId" name="warehouseId" className="field" required>
            <option value="">Select warehouse</option>
            {warehouses.map((warehouse) => (
              <option key={warehouse.id} value={warehouse.id}>
                {warehouse.code} · {warehouse.name}
              </option>
            ))}
          </select>
          {state?.errors?.warehouseId ? (
            <p className="mt-1 text-sm text-danger">{state.errors.warehouseId[0]}</p>
          ) : null}
        </div>
        <div>
          <label htmlFor="wheatType" className="mb-1 block text-sm font-medium">
            Wheat type
          </label>
          <select id="wheatType" name="wheatType" className="field" required>
            <option value="">Select type</option>
            <option value="LOCAL">Local</option>
            <option value="IMPORTED">Imported</option>
          </select>
          {state?.errors?.wheatType ? (
            <p className="mt-1 text-sm text-danger">{state.errors.wheatType[0]}</p>
          ) : null}
        </div>
        <div>
          <label htmlFor="sourceReference" className="mb-1 block text-sm font-medium">
            Source / shipment reference
          </label>
          <input
            id="sourceReference"
            name="sourceReference"
            className="field"
            required
          />
          {state?.errors?.sourceReference ? (
            <p className="mt-1 text-sm text-danger">{state.errors.sourceReference[0]}</p>
          ) : null}
        </div>
        <div>
          <label htmlFor="stockInDate" className="mb-1 block text-sm font-medium">
            Date
          </label>
          <input
            id="stockInDate"
            name="stockInDate"
            type="date"
            defaultValue={today}
            className="field"
            required
          />
          {state?.errors?.stockInDate ? (
            <p className="mt-1 text-sm text-danger">{state.errors.stockInDate[0]}</p>
          ) : null}
        </div>
      </div>
      </section>

      <section className="card space-y-3 p-6">
        <SectionTitle
          step="Step 2"
          title="Bag lines"
          description="Enter bag weight and number of bags. This adds GOOD stock only."
        />
        <BagLinesEditor namePrefix="stockin" lines={lines} onChange={setLines} />
        {state?.errors?.lines ? (
          <p className="text-sm text-danger">{state.errors.lines[0]}</p>
        ) : null}
        <div className="rounded-2xl bg-mint px-4 py-3 text-sm">
          Stock In total: <span className="font-semibold">{formatPreviewKg(totalKg)}</span>
          {" · "}
          {formatPreviewMt(totalKg)}.
        </div>
      </section>

      <section className="card space-y-4 p-6">
        <SectionTitle
          step="Step 3"
          title="Documents and confirmation"
        />
      <div>
        <label htmlFor="documents" className="mb-1 block text-sm font-medium">
          Documents
        </label>
        <input
          id="documents"
          name="documents"
          type="file"
          multiple
          accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
          className="block w-full rounded-2xl border border-dashed border-line bg-[#f7fbf8] px-4 py-3 text-sm"
        />
        <p className="mt-1 text-xs text-muted">
          Optional. PDF, JPEG, PNG, or WebP. Up to 5 files, 5 MB each. Files stay private.
        </p>
      </div>

      <div>
        <label htmlFor="remarks" className="mb-1 block text-sm font-medium">
          Remarks
        </label>
        <textarea id="remarks" name="remarks" className="field" />
      </div>

      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="confirmLocked" value="yes" className="mt-1" required />
        <span>
          I confirm this Stock In is correct. After submit it is locked and cannot
          be edited by a warehouse admin.
        </span>
      </label>
      {state?.errors?.confirmLocked ? (
        <p className="text-sm text-danger">{state.errors.confirmLocked[0]}</p>
      ) : null}

      {state?.message ? (
        <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-danger">
          {state.message}
        </p>
      ) : null}

      <div className="max-w-xs">
        <SubmitButton pendingLabel="Saving Stock In...">Submit Stock In</SubmitButton>
      </div>
      </section>
    </form>
  );
}
