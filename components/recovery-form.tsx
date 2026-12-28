"use client";

import { useMemo, useState } from "react";
import { useActionState } from "react";
import { createRecoveryAction } from "@/app/actions/recovery";
import { BagLinesEditor, type BagLineDraft } from "@/components/bag-lines-editor";
import { SubmitButton } from "@/components/submit-button";
import { SectionTitle } from "@/components/ui";
import { formatPreviewKg, previewLineKg } from "@/lib/stock-format";

type WarehouseOption = {
  id: string;
  name: string;
  code: string;
  capacityKg: string;
  currentKg: string;
};

const emptyLine = (): BagLineDraft => ({
  bagWeightKg: "",
  numberOfBags: "",
  condition: "GOOD",
});

export function RecoveryForm({
  warehouses,
  lockedWarehouseId,
  today,
}: {
  warehouses: WarehouseOption[];
  lockedWarehouseId?: string;
  today: string;
}) {
  const [state, action] = useActionState(createRecoveryAction, undefined);
  const [preview, setPreview] = useState(false);
  const [warehouseId, setWarehouseId] = useState(lockedWarehouseId ?? "");
  const [wheatType, setWheatType] = useState<"LOCAL" | "IMPORTED" | "">("");
  const [lines, setLines] = useState<BagLineDraft[]>([emptyLine()]);

  const payload = useMemo(
    () =>
      lines
        .filter((line) => line.bagWeightKg.trim() || line.numberOfBags.trim())
        .map((line) => ({
          bagWeightKg: line.bagWeightKg.trim(),
          numberOfBags: line.numberOfBags.trim(),
          condition: line.condition ?? "GOOD",
        })),
    [lines],
  );

  const goodKg = payload
    .filter((line) => line.condition === "GOOD")
    .reduce((sum, line) => sum + previewLineKg(line.bagWeightKg, line.numberOfBags), 0);
  const damagedKg = payload
    .filter((line) => line.condition === "DAMAGED")
    .reduce((sum, line) => sum + previewLineKg(line.bagWeightKg, line.numberOfBags), 0);
  const totalKg = goodKg + damagedKg;

  const selected = warehouses.find((warehouse) => warehouse.id === warehouseId);
  const nextKg = selected ? Number(selected.currentKg) + totalKg : 0;
  const overCapacity = selected ? nextKg > Number(selected.capacityKg) : false;

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="lines" value={JSON.stringify(payload)} />
      {lockedWarehouseId ? (
        <input type="hidden" name="warehouseId" value={lockedWarehouseId} />
      ) : null}

      <div className={preview ? "hidden" : "space-y-5"}>
        <section className="card p-6">
          <SectionTitle
            step="Step 1"
            title="Warehouse and wheat"
            description="Recovery is recorded against one warehouse and one wheat type."
          />
          <div className="grid gap-4 md:grid-cols-2">
            {!lockedWarehouseId ? (
              <div>
                <label htmlFor="warehouseId" className="mb-1 block text-sm font-medium">
                  Warehouse
                </label>
                <select
                  id="warehouseId"
                  name="warehouseId"
                  className="field"
                  value={warehouseId}
                  onChange={(event) => setWarehouseId(event.target.value)}
                >
                  <option value="">Select warehouse</option>
                  {warehouses.map((warehouse) => (
                    <option key={warehouse.id} value={warehouse.id}>
                      {warehouse.code} · {warehouse.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="rounded-2xl bg-mint/70 px-4 py-3 text-sm">
                <p className="font-medium">
                  {selected ? `${selected.code} · ${selected.name}` : "Your warehouse"}
                </p>
                <p className="mt-1 text-muted">This recovery stays on your assigned warehouse.</p>
              </div>
            )}
            <div>
              <label htmlFor="wheatType" className="mb-1 block text-sm font-medium">
                Wheat type
              </label>
              <select
                id="wheatType"
                name="wheatType"
                className="field"
                value={wheatType}
                onChange={(event) =>
                  setWheatType(event.target.value as "LOCAL" | "IMPORTED" | "")
                }
              >
                <option value="">Select type</option>
                <option value="LOCAL">Local</option>
                <option value="IMPORTED">Imported</option>
              </select>
            </div>
            <Field id="recoveryDate" label="Recovery date" type="date" defaultValue={today} />
            <Field id="place" label="Place of recovery" />
          </div>
        </section>

        <section className="card space-y-3 p-6">
          <SectionTitle
            step="Step 2"
            title="Recovered bags"
            description="Good bags add available stock. Damaged bags are stored separately and cannot be dispatched."
          />
          <BagLinesEditor
            namePrefix="recovery"
            lines={lines}
            onChange={setLines}
            showCondition
          />
          <div className="rounded-2xl bg-mint px-4 py-3 text-sm">
            Good {formatPreviewKg(goodKg)} · Damaged {formatPreviewKg(damagedKg)} · Total{" "}
            {formatPreviewKg(totalKg)}
          </div>
          {overCapacity && selected ? (
            <p className="rounded-xl bg-[#fff6e8] px-3 py-2 text-sm text-[#8a5a12]">
              This recovery will take {selected.name} over capacity. Capacity is{" "}
              {formatPreviewKg(Number(selected.capacityKg))}. Current stock is{" "}
              {formatPreviewKg(Number(selected.currentKg))}. You can still submit.
            </p>
          ) : null}
        </section>

        <section className="card p-6">
          <SectionTitle
            step="Step 3"
            title="Recovered from"
            description="Person from whom the wheat was recovered."
          />
          <div className="grid gap-4 md:grid-cols-2">
            <Field id="recoveredFromName" label="Name" />
            <Field id="recoveredFromFather" label="Father name" />
            <Field id="recoveredFromCnic" label="CNIC" placeholder="00000-0000000-0" />
            <Field id="recoveredFromPhone" label="Phone" placeholder="03001234567" />
            <div className="md:col-span-2">
              <label htmlFor="recoveredFromAddress" className="mb-1 block text-sm font-medium">
                Address
              </label>
              <textarea id="recoveredFromAddress" name="recoveredFromAddress" className="field" />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="cnicImage" className="mb-1 block text-sm font-medium">
                CNIC image
              </label>
              <input
                id="cnicImage"
                name="cnicImage"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="block w-full rounded-2xl border border-dashed border-line bg-[#f7fbf8] px-4 py-3 text-sm"
              />
              <p className="mt-1 text-xs text-muted">Optional. JPEG, PNG, or WebP, up to 5 MB.</p>
            </div>
          </div>
        </section>

        <section className="card p-6">
          <SectionTitle step="Step 4" title="Recovery details" />
          <div className="grid gap-4 md:grid-cols-2">
            <Field id="recoveringOfficerName" label="Recovering officer name" />
            <Field id="firCaseNumber" label="FIR / case number" required={false} />
            <div className="md:col-span-2">
              <label htmlFor="reason" className="mb-1 block text-sm font-medium">
                Reason
              </label>
              <textarea id="reason" name="reason" className="field" />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="remarks" className="mb-1 block text-sm font-medium">
                Remarks
              </label>
              <textarea id="remarks" name="remarks" className="field" />
              <p className="mt-1 text-xs text-muted">Optional.</p>
            </div>
            <div className="md:col-span-2">
              <label htmlFor="attachments" className="mb-1 block text-sm font-medium">
                Photos and documents
              </label>
              <input
                id="attachments"
                name="attachments"
                type="file"
                multiple
                accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
                className="block w-full rounded-2xl border border-dashed border-line bg-[#f7fbf8] px-4 py-3 text-sm"
              />
              <p className="mt-1 text-xs text-muted">
                Optional. PDF, JPEG, PNG, or WebP. Up to 5 files, 5 MB each. Files stay private.
              </p>
            </div>
          </div>
        </section>

        <button type="button" className="btn btn-primary" onClick={() => setPreview(true)}>
          Review recovery
        </button>
      </div>

      <div className={preview ? "space-y-5" : "hidden"}>
        <section className="card p-6">
          <SectionTitle
            step="Confirm"
            title="Check this recovery"
            description="After submit, this record is locked. Good stock becomes available. Damaged stock stays separate."
          />
          <dl className="grid gap-3 text-sm md:grid-cols-2">
            <PreviewItem label="Wheat type" value={wheatType || "—"} />
            <PreviewItem label="Good quantity" value={formatPreviewKg(goodKg)} />
            <PreviewItem label="Damaged quantity" value={formatPreviewKg(damagedKg)} />
            <PreviewItem label="Total" value={formatPreviewKg(totalKg)} />
          </dl>
          {overCapacity ? (
            <p className="mt-4 rounded-xl bg-[#fff6e8] px-3 py-2 text-sm text-[#8a5a12]">
              This recovery is over warehouse capacity. It will still be saved.
            </p>
          ) : null}
          <label className="mt-5 flex items-start gap-2 text-sm">
            <input type="checkbox" name="confirmLocked" value="yes" className="mt-1" required={preview} />
            <span>I confirm this recovery is correct and cannot be edited after submit.</span>
          </label>
        </section>

        {state?.message ? (
          <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-danger">{state.message}</p>
        ) : null}
        {state?.errors ? (
          <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-danger">
            Please correct the highlighted fields and review again.
          </p>
        ) : null}

        <div className="flex flex-wrap gap-3">
          <button type="button" className="btn btn-secondary" onClick={() => setPreview(false)}>
            Back to edit
          </button>
          <div className="max-w-xs">
            <SubmitButton pendingLabel="Saving recovery...">Submit recovery</SubmitButton>
          </div>
        </div>
      </div>
    </form>
  );
}

function Field({
  id,
  label,
  type = "text",
  required = true,
  placeholder,
  defaultValue,
}: {
  id: string;
  label: string;
  type?: string;
  required?: boolean;
  placeholder?: string;
  defaultValue?: string;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        name={id}
        type={type}
        required={required}
        placeholder={placeholder}
        defaultValue={defaultValue}
        className="field"
      />
    </div>
  );
}

function PreviewItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-mint/60 px-4 py-3">
      <dt className="text-xs font-medium tracking-wide text-muted uppercase">{label}</dt>
      <dd className="mt-1 font-medium">{value}</dd>
    </div>
  );
}
