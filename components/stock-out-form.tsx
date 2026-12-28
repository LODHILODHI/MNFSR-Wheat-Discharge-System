"use client";

import { useMemo, useState } from "react";
import { useActionState } from "react";
import { createDispatchAction } from "@/app/actions/dispatch";
import { BagLinesEditor, type BagLineDraft } from "@/components/bag-lines-editor";
import { SubmitButton } from "@/components/submit-button";
import { SectionTitle } from "@/components/ui";
import { PAKISTAN_PROVINCES } from "@/lib/pakistan";
import { formatPreviewKg, previewLineKg } from "@/lib/stock-format";

type WarehouseOption = { id: string; name: string; code: string };
type BalanceOption = {
  warehouseId: string;
  wheatType: "LOCAL" | "IMPORTED";
  bagWeightKg: string;
  bags: number;
  quantityKg: string;
};

const emptyLine = (): BagLineDraft => ({ bagWeightKg: "", numberOfBags: "" });

export function StockOutForm({
  warehouses,
  balances,
  lockedWarehouseId,
}: {
  warehouses: WarehouseOption[];
  balances: BalanceOption[];
  lockedWarehouseId?: string;
}) {
  const [state, action] = useActionState(createDispatchAction, undefined);
  const [preview, setPreview] = useState(false);
  const [warehouseId, setWarehouseId] = useState(lockedWarehouseId ?? "");
  const [wheatType, setWheatType] = useState<"LOCAL" | "IMPORTED" | "">("");
  const [requestedKg, setRequestedKg] = useState("");
  const [lines, setLines] = useState<BagLineDraft[]>([emptyLine()]);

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

  const releasedKg = payload.reduce(
    (sum, line) => sum + previewLineKg(line.bagWeightKg, String(line.numberOfBags)),
    0,
  );
  const requested = Number(requestedKg);
  const differenceKg =
    Number.isFinite(requested) && requestedKg.trim() ? releasedKg - requested : 0;

  const visibleBalances = balances.filter(
    (balance) =>
      balance.warehouseId === warehouseId &&
      (!wheatType || balance.wheatType === wheatType),
  );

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
            title="Request and wheat"
            description="One Stock Out is one truck and one wheat type. Only GOOD stock can be released."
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
            ) : null}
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
            <Field id="requestedKg" label="Requested quantity (kg)" value={requestedKg} onChange={setRequestedKg} />
            <Field id="requestReference" label="Request reference" required={false} />
            <Field id="requestDate" label="Request date" type="date" required={false} />
          </div>
          {visibleBalances.length > 0 ? (
            <div className="mt-4 rounded-2xl bg-mint/70 px-4 py-3 text-sm">
              <p className="font-medium">Available GOOD stock</p>
              <ul className="mt-2 space-y-1 text-muted">
                {visibleBalances.map((balance) => (
                  <li key={`${balance.wheatType}-${balance.bagWeightKg}`}>
                    {balance.wheatType === "LOCAL" ? "Local" : "Imported"} ·{" "}
                    {balance.bagWeightKg} kg · {balance.bags} bags · {balance.quantityKg} kg
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="mt-4 text-sm text-muted">
              Select a warehouse and wheat type to see available GOOD stock.
            </p>
          )}
        </section>

        <section className="card space-y-3 p-6">
          <SectionTitle step="Step 2" title="Bag lines" description="Released quantity is the sum of these lines." />
          <BagLinesEditor namePrefix="stockout" lines={lines} onChange={setLines} />
          <div className="rounded-2xl bg-mint px-4 py-3 text-sm">
            Requested {requestedKg || "0"} kg · Released {formatPreviewKg(releasedKg)} · Difference{" "}
            {differenceKg.toFixed(3)} kg
          </div>
          {differenceKg > 0 ? (
            <Field
              id="overReleaseRemark"
              label="Over-release remark"
              hint="Required because released quantity is more than requested."
            />
          ) : (
            <input type="hidden" name="overReleaseRemark" value="" />
          )}
        </section>

        <section className="card p-6">
          <SectionTitle step="Step 3" title="Destination" />
          <div className="grid gap-4 md:grid-cols-2">
            <Field id="destinationPlace" label="Place" />
            <div>
              <label htmlFor="destinationProvince" className="mb-1 block text-sm font-medium">
                Province
              </label>
              <select id="destinationProvince" name="destinationProvince" className="field" defaultValue="">
                <option value="" disabled>
                  Select province
                </option>
                {PAKISTAN_PROVINCES.map((province) => (
                  <option key={province} value={province}>
                    {province}
                  </option>
                ))}
              </select>
            </div>
            <Field id="destinationDistrict" label="District" />
            <Field id="receiverName" label="Receiver name" />
            <Field id="receiverPhone" label="Receiver phone" placeholder="03001234567" />
            <div className="md:col-span-2">
              <label htmlFor="destinationAddress" className="mb-1 block text-sm font-medium">
                Address
              </label>
              <textarea id="destinationAddress" name="destinationAddress" className="field" />
            </div>
          </div>
        </section>

        <section className="card p-6">
          <SectionTitle step="Step 4" title="Vehicle and driver" />
          <div className="grid gap-4 md:grid-cols-2">
            <Field id="vehicleRegistration" label="Vehicle registration" />
            <Field id="vehicleType" label="Vehicle type" />
            <Field id="transporter" label="Transporter" />
            <Field id="driverName" label="Driver name" />
            <Field id="driverCnic" label="Driver CNIC" placeholder="00000-0000000-0" />
            <Field id="driverPhone" label="Driver phone" placeholder="03001234567" />
            <Field id="licenceNumber" label="Licence number" />
            <Field id="licenceExpiry" label="Licence expiry" type="date" />
          </div>
        </section>

        <section className="card space-y-4 p-6">
          <SectionTitle
            step="Step 5"
            title="Photos"
            description="CNIC, licence, and all four vehicle sides are required. Use the camera on a phone if needed."
          />
          <PhotoField name="cnicImage" label="Driver CNIC image" />
          <PhotoField name="licenceImage" label="Driver licence image" />
          <PhotoField name="vehicleFront" label="Vehicle front" />
          <PhotoField name="vehicleBack" label="Vehicle back" />
          <PhotoField name="vehicleLeft" label="Vehicle left" />
          <PhotoField name="vehicleRight" label="Vehicle right" />
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="plateVisibleConfirmed" value="yes" className="mt-1" />
            <span>The number plate is visible in the front and back photos.</span>
          </label>
        </section>

        <button type="button" className="btn btn-primary" onClick={() => setPreview(true)}>
          Review Stock Out
        </button>
      </div>

      <div className={preview ? "space-y-5" : "hidden"}>
        <section className="card p-6">
          <SectionTitle
            step="Confirm"
            title="Check this Stock Out"
            description="After submit, this record is locked and stock is deducted."
          />
          <dl className="grid gap-3 text-sm md:grid-cols-2">
            <PreviewItem label="Wheat type" value={wheatType || "—"} />
            <PreviewItem label="Requested" value={`${requestedKg || "0"} kg`} />
            <PreviewItem label="Released" value={formatPreviewKg(releasedKg)} />
            <PreviewItem label="Difference" value={`${differenceKg.toFixed(3)} kg`} />
          </dl>
          <label className="mt-5 flex items-start gap-2 text-sm">
            <input type="checkbox" name="confirmLocked" value="yes" className="mt-1" required={preview} />
            <span>I confirm this Stock Out is correct and cannot be edited after submit.</span>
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
            <SubmitButton pendingLabel="Saving Stock Out...">Submit Stock Out</SubmitButton>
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
  required = false,
  placeholder,
  hint,
  value,
  onChange,
}: {
  id: string;
  label: string;
  type?: string;
  required?: boolean;
  placeholder?: string;
  hint?: string;
  value?: string;
  onChange?: (value: string) => void;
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
        className="field"
        value={value}
        onChange={onChange ? (event) => onChange(event.target.value) : undefined}
      />
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

function PhotoField({ name, label }: { name: string; label: string }) {
  return (
    <div>
      <label htmlFor={name} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      <input
        id={name}
        name={name}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        className="block w-full rounded-2xl border border-dashed border-line bg-[#f7fbf8] px-4 py-3 text-sm"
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
