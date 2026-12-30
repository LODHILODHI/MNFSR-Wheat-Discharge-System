"use client";

import { useEffect, useState, useTransition } from "react";
import { useActionState } from "react";
import { createRecoveryAction, updateRecoveryAction } from "@/app/actions/recovery";
import { QuantityEntryFields } from "@/components/quantity-entry-fields";
import { SectionTitle } from "@/components/ui";
import { isCnic } from "@/lib/cnic";
import { isPakistanMobile } from "@/lib/phone";
import {
  emptyQuantityEntry,
  formatEnteredQuantity,
  resolveQuantityEntry,
  type QuantityEntryState,
} from "@/lib/quantity-entry";
import { formatPreviewKg } from "@/lib/stock-format";

type WarehouseOption = {
  id: string;
  name: string;
  code: string;
};
type FieldErrors = Record<string, string[] | undefined>;

const FIELD_LABELS: Record<string, string> = {
  warehouseId: "Warehouse",
  wheatType: "Wheat type",
  recoveryDate: "Recovery date",
  place: "Place of recovery",
  recoveredFromName: "Name",
  recoveredFromFather: "Father name",
  recoveredFromCnic: "CNIC",
  recoveredFromPhone: "Phone",
  recoveredFromAddress: "Address",
  recoveringOfficerName: "Recovering officer name",
  firCaseNumber: "FIR / case number",
  reason: "Reason",
  remarks: "Remarks",
  goodQuantity: "Good quantity",
  damagedQuantity: "Damaged quantity",
  confirmLocked: "Confirmation",
};

function firstError(errors: FieldErrors | undefined, field: string) {
  return errors?.[field]?.[0];
}

function errorEntries(errors: FieldErrors | undefined) {
  if (!errors) return [];
  return Object.entries(errors).flatMap(([field, messages]) =>
    (messages ?? []).map((message) => ({
      field,
      label: FIELD_LABELS[field] ?? field,
      message,
    })),
  );
}

export type RecoveryFormInitial = {
  warehouseId: string;
  wheatType: "LOCAL" | "IMPORTED";
  recoveryDate: string;
  place: string;
  recoveredFromName: string;
  recoveredFromFather: string;
  recoveredFromCnic: string;
  recoveredFromPhone: string;
  recoveredFromAddress: string;
  recoveringOfficerName: string;
  firCaseNumber: string;
  reason: string;
  remarks: string;
  good: QuantityEntryState;
  damaged: QuantityEntryState;
};

export function RecoveryForm({
  warehouses,
  lockedWarehouseId,
  today,
  requireAllFields = true,
  recoveryId,
  initial,
}: {
  warehouses: WarehouseOption[];
  lockedWarehouseId?: string;
  today: string;
  requireAllFields?: boolean;
  recoveryId?: string;
  initial?: RecoveryFormInitial;
}) {
  const [state, formAction] = useActionState(
    recoveryId ? updateRecoveryAction : createRecoveryAction,
    undefined,
  );
  const [pending, startTransition] = useTransition();
  const [preview, setPreview] = useState(false);
  const [warehouseId, setWarehouseId] = useState(initial?.warehouseId ?? lockedWarehouseId ?? "");
  const [wheatType, setWheatType] = useState<"LOCAL" | "IMPORTED" | "">(initial?.wheatType ?? "");
  const [recoveryDate, setRecoveryDate] = useState(initial?.recoveryDate ?? today);
  const [place, setPlace] = useState(initial?.place ?? "");
  const [recoveredFromName, setRecoveredFromName] = useState(initial?.recoveredFromName ?? "");
  const [recoveredFromFather, setRecoveredFromFather] = useState(initial?.recoveredFromFather ?? "");
  const [recoveredFromCnic, setRecoveredFromCnic] = useState(initial?.recoveredFromCnic ?? "");
  const [recoveredFromPhone, setRecoveredFromPhone] = useState(initial?.recoveredFromPhone ?? "");
  const [recoveredFromAddress, setRecoveredFromAddress] = useState(initial?.recoveredFromAddress ?? "");
  const [recoveringOfficerName, setRecoveringOfficerName] = useState(initial?.recoveringOfficerName ?? "");
  const [firCaseNumber, setFirCaseNumber] = useState(initial?.firCaseNumber ?? "");
  const [reason, setReason] = useState(initial?.reason ?? "");
  const [remarks, setRemarks] = useState(initial?.remarks ?? "");
  const [cnicImage, setCnicImage] = useState<File | null>(null);
  const [attachments, setAttachments] = useState<File[]>([]);
  const [confirmLocked, setConfirmLocked] = useState(false);
  const [goodEntry, setGoodEntry] = useState<QuantityEntryState>(initial?.good ?? emptyQuantityEntry("0"));
  const [damagedEntry, setDamagedEntry] = useState<QuantityEntryState>(
    initial?.damaged ?? emptyQuantityEntry("0"),
  );
  const [clientErrors, setClientErrors] = useState<FieldErrors>({});

  const goodResolved = resolveQuantityEntry(goodEntry, { label: "Good quantity", allowZero: true });
  const damagedResolved = resolveQuantityEntry(damagedEntry, {
    label: "Damaged quantity",
    allowZero: true,
  });
  const goodQuantity = goodResolved.ok ? goodResolved.kg : 0;
  const damagedQuantity = damagedResolved.ok ? damagedResolved.kg : 0;
  const totalKg = goodQuantity + damagedQuantity;

  const selected = warehouses.find((warehouse) => warehouse.id === warehouseId);

  const errors = state?.errors ?? clientErrors;
  const listedErrors = errorEntries(errors);

  useEffect(() => {
    if (!state?.errors) return;
    const keys = Object.keys(state.errors).filter((key) => state.errors?.[key]?.length);
    if (keys.length === 1 && keys[0] === "confirmLocked") return;
    setPreview(false);
  }, [state]);

  function validateBeforeReview() {
    const next: FieldErrors = {};
    if (!warehouseId) next.warehouseId = ["Select a warehouse."];
    if (!wheatType) next.wheatType = ["Select Local or Imported wheat."];
    if ((requireAllFields || recoveryDate) && !/^\d{4}-\d{2}-\d{2}$/.test(recoveryDate)) {
      next.recoveryDate = ["Enter a valid recovery date."];
    } else if (recoveryDate && recoveryDate > today) {
      next.recoveryDate = ["Recovery date cannot be in the future."];
    }
    if (requireAllFields && place.trim().length < 2) next.place = ["Place is required."];
    if (!goodResolved.ok) {
      next.goodQuantity = [goodResolved.message];
    }
    if (!damagedResolved.ok) {
      next.damagedQuantity = [damagedResolved.message];
    }
    if (goodResolved.ok && damagedResolved.ok && goodResolved.kg <= 0 && damagedResolved.kg <= 0) {
      next.goodQuantity = ["Enter a good or damaged quantity greater than 0."];
    }
    if (requireAllFields && recoveredFromName.trim().length < 2) {
      next.recoveredFromName = ["Name is required."];
    }
    if (requireAllFields && recoveredFromFather.trim().length < 2) {
      next.recoveredFromFather = ["Father name is required."];
    }
    if ((requireAllFields || recoveredFromCnic.trim()) && !isCnic(recoveredFromCnic)) {
      next.recoveredFromCnic = ["CNIC must be in the format 00000-0000000-0."];
    }
    if ((requireAllFields || recoveredFromPhone.trim()) && !isPakistanMobile(recoveredFromPhone)) {
      next.recoveredFromPhone = ["Enter a valid mobile number, for example 03001234567."];
    }
    if (requireAllFields && recoveredFromAddress.trim().length < 5) {
      next.recoveredFromAddress = ["Address is required."];
    }
    if (requireAllFields && recoveringOfficerName.trim().length < 2) {
      next.recoveringOfficerName = ["Recovering officer name is required."];
    }
    if (requireAllFields && reason.trim().length < 5) next.reason = ["Reason is required."];
    return next;
  }

  function submitRecovery() {
    if (!confirmLocked) {
      setClientErrors({
        confirmLocked: ["Confirm that this recovery is correct."],
      });
      return;
    }

    const formData = new FormData();
    if (recoveryId) formData.set("recoveryId", recoveryId);
    formData.set("warehouseId", warehouseId);
    formData.set("wheatType", wheatType);
    formData.set("recoveryDate", recoveryDate || today);
    formData.set("place", place);
    formData.set("recoveredFromName", recoveredFromName);
    formData.set("recoveredFromFather", recoveredFromFather);
    formData.set("recoveredFromCnic", recoveredFromCnic);
    formData.set("recoveredFromPhone", recoveredFromPhone);
    formData.set("recoveredFromAddress", recoveredFromAddress);
    formData.set("recoveringOfficerName", recoveringOfficerName);
    formData.set("firCaseNumber", firCaseNumber);
    formData.set("reason", reason);
    formData.set("remarks", remarks);
    formData.set("goodUnit", goodEntry.unit);
    formData.set("goodQuantity", goodEntry.quantity);
    formData.set("goodBagWeightKg", goodEntry.bagWeightKg);
    formData.set("goodBags", goodEntry.bags);
    formData.set("damagedUnit", damagedEntry.unit);
    formData.set("damagedQuantity", damagedEntry.quantity);
    formData.set("damagedBagWeightKg", damagedEntry.bagWeightKg);
    formData.set("damagedBags", damagedEntry.bags);
    formData.set("confirmLocked", "yes");
    if (cnicImage) formData.set("cnicImage", cnicImage);
    for (const file of attachments) formData.append("attachments", file);

    setClientErrors({});
    startTransition(() => {
      formAction(formData);
    });
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        submitRecovery();
      }}
    >
      <div className={preview ? "hidden" : "space-y-5"}>
        {listedErrors.length > 0 ? <ErrorSummary errors={listedErrors} /> : null}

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
                  aria-invalid={Boolean(firstError(errors, "warehouseId"))}
                  onChange={(event) => setWarehouseId(event.target.value)}
                >
                  <option value="">Select warehouse</option>
                  {warehouses.map((warehouse) => (
                    <option key={warehouse.id} value={warehouse.id}>
                      {warehouse.code} · {warehouse.name}
                    </option>
                  ))}
                </select>
                <FieldError message={firstError(errors, "warehouseId")} />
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
                aria-invalid={Boolean(firstError(errors, "wheatType"))}
                onChange={(event) =>
                  setWheatType(event.target.value as "LOCAL" | "IMPORTED" | "")
                }
              >
                <option value="">Select type</option>
                <option value="LOCAL">Local</option>
                <option value="IMPORTED">Imported</option>
              </select>
              <FieldError message={firstError(errors, "wheatType")} />
            </div>
            <Field
              id="recoveryDate"
              label="Recovery date"
              type="date"
              value={recoveryDate}
              onChange={setRecoveryDate}
              error={firstError(errors, "recoveryDate")}
              max={today}
            />
            <Field
              id="place"
              label="Place of recovery"
              value={place}
              onChange={setPlace}
              error={firstError(errors, "place")}
            />
          </div>
        </section>

        <section className="card space-y-3 p-6">
          <SectionTitle
            step="Step 2"
            title="Recovered quantity"
            description="Enter good and damaged quantity in kg, MT, or bags. Good quantity adds available stock. Damaged quantity stays separate and cannot be dispatched."
          />
          <div className="grid gap-4 md:grid-cols-2">
            <QuantityEntryFields
              idPrefix="good"
              label="Good quantity"
              value={goodEntry}
              onChange={setGoodEntry}
              error={firstError(errors, "goodQuantity")}
              allowZero
            />
            <QuantityEntryFields
              idPrefix="damaged"
              label="Damaged quantity"
              value={damagedEntry}
              onChange={setDamagedEntry}
              error={firstError(errors, "damagedQuantity")}
              allowZero
            />
          </div>
          <div className="rounded-2xl bg-mint px-4 py-3 text-sm">
            Good {formatPreviewKg(goodQuantity)} · Damaged {formatPreviewKg(damagedQuantity)} · Total{" "}
            {formatPreviewKg(totalKg)}
          </div>
        </section>

        <section className="card p-6">
          <SectionTitle
            step="Step 3"
            title="Recovered from"
            description="Person from whom the wheat was recovered."
          />
          <div className="grid gap-4 md:grid-cols-2">
            <Field
              id="recoveredFromName"
              label="Name"
              value={recoveredFromName}
              onChange={setRecoveredFromName}
              error={firstError(errors, "recoveredFromName")}
            />
            <Field
              id="recoveredFromFather"
              label="Father name"
              value={recoveredFromFather}
              onChange={setRecoveredFromFather}
              error={firstError(errors, "recoveredFromFather")}
            />
            <Field
              id="recoveredFromCnic"
              label="CNIC"
              placeholder="00000-0000000-0"
              value={recoveredFromCnic}
              onChange={setRecoveredFromCnic}
              error={firstError(errors, "recoveredFromCnic")}
            />
            <Field
              id="recoveredFromPhone"
              label="Phone"
              placeholder="03001234567"
              value={recoveredFromPhone}
              onChange={setRecoveredFromPhone}
              error={firstError(errors, "recoveredFromPhone")}
            />
            <div className="md:col-span-2">
              <label htmlFor="recoveredFromAddress" className="mb-1 block text-sm font-medium">
                Address
              </label>
              <textarea
                id="recoveredFromAddress"
                name="recoveredFromAddress"
                className="field"
                value={recoveredFromAddress}
                aria-invalid={Boolean(firstError(errors, "recoveredFromAddress"))}
                onChange={(event) => setRecoveredFromAddress(event.target.value)}
              />
              <FieldError message={firstError(errors, "recoveredFromAddress")} />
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
                onChange={(event) => setCnicImage(event.target.files?.[0] ?? null)}
              />
              {cnicImage ? (
                <p className="mt-1 text-xs text-muted">Selected: {cnicImage.name}</p>
              ) : null}
              <p className="mt-1 text-xs text-muted">Optional. JPEG, PNG, or WebP, up to 5 MB.</p>
            </div>
          </div>
        </section>

        <section className="card p-6">
          <SectionTitle step="Step 4" title="Recovery details" />
          <div className="grid gap-4 md:grid-cols-2">
            <Field
              id="recoveringOfficerName"
              label="Recovering officer name"
              value={recoveringOfficerName}
              onChange={setRecoveringOfficerName}
              error={firstError(errors, "recoveringOfficerName")}
            />
            <Field
              id="firCaseNumber"
              label="FIR / case number"
              value={firCaseNumber}
              onChange={setFirCaseNumber}
              error={firstError(errors, "firCaseNumber")}
            />
            <div className="md:col-span-2">
              <label htmlFor="reason" className="mb-1 block text-sm font-medium">
                Reason
              </label>
              <textarea
                id="reason"
                name="reason"
                className="field"
                value={reason}
                aria-invalid={Boolean(firstError(errors, "reason"))}
                onChange={(event) => setReason(event.target.value)}
              />
              <FieldError message={firstError(errors, "reason")} />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="remarks" className="mb-1 block text-sm font-medium">
                Remarks
              </label>
              <textarea
                id="remarks"
                name="remarks"
                className="field"
                value={remarks}
                onChange={(event) => setRemarks(event.target.value)}
              />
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
                onChange={(event) => setAttachments(Array.from(event.target.files ?? []))}
              />
              {attachments.length > 0 ? (
                <p className="mt-1 text-xs text-muted">
                  Selected: {attachments.map((file) => file.name).join(", ")}
                </p>
              ) : null}
              <p className="mt-1 text-xs text-muted">
                Optional. PDF, JPEG, PNG, or WebP. Up to 5 files, 5 MB each. Files stay private.
              </p>
            </div>
          </div>
        </section>

        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            const next = validateBeforeReview();
            setClientErrors(next);
            if (Object.keys(next).length > 0) return;
            setPreview(true);
          }}
        >
          Review recovery
        </button>
      </div>

      <div className={preview ? "space-y-5" : "hidden"}>
        <section className="card p-6">
          <SectionTitle
            step="Confirm"
            title="Check this recovery"
            description="Good stock becomes available. Damaged stock stays separate."
          />
          <dl className="grid gap-3 text-sm md:grid-cols-2">
            <PreviewItem label="Wheat type" value={wheatType || "—"} />
            <PreviewItem
              label="Good quantity"
              value={goodResolved.ok ? formatEnteredQuantity(goodResolved) : "—"}
            />
            <PreviewItem
              label="Damaged quantity"
              value={damagedResolved.ok ? formatEnteredQuantity(damagedResolved) : "—"}
            />
            <PreviewItem label="Total" value={formatPreviewKg(totalKg)} />
          </dl>
          <label
            className={`mt-5 flex items-start gap-2 rounded-2xl px-3 py-2 text-sm ${
              firstError(errors, "confirmLocked") ? "field-invalid" : ""
            }`}
          >
            <input
              type="checkbox"
              name="confirmLocked"
              value="yes"
              className="mt-1"
              checked={confirmLocked}
              onChange={(event) => setConfirmLocked(event.target.checked)}
            />
            <span>I confirm this recovery is correct.</span>
          </label>
          <FieldError message={firstError(errors, "confirmLocked")} />
        </section>

        {state?.message ? (
          <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-danger">{state.message}</p>
        ) : null}
        {listedErrors.length > 0 ? <ErrorSummary errors={listedErrors} /> : null}

        <div className="flex flex-wrap gap-3">
          <button type="button" className="btn btn-secondary" onClick={() => setPreview(false)}>
            Back to edit
          </button>
          <div className="max-w-xs">
            <button
              type="submit"
              disabled={pending}
              className="btn btn-primary w-full disabled:cursor-not-allowed disabled:opacity-70"
            >
              {pending ? "Saving recovery..." : recoveryId ? "Save recovery" : "Submit recovery"}
            </button>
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
  placeholder,
  value,
  onChange,
  error,
  max,
}: {
  id: string;
  label: string;
  type?: string;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  max?: string;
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
        placeholder={placeholder}
        max={max}
        className="field"
        value={value}
        aria-invalid={Boolean(error)}
        onChange={(event) => onChange(event.target.value)}
      />
      <FieldError message={error} />
    </div>
  );
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="mt-1 text-sm text-danger">{message}</p>;
}

function ErrorSummary({
  errors,
}: {
  errors: Array<{ field: string; label: string; message: string }>;
}) {
  return (
    <div className="rounded-xl bg-red-50 px-3 py-2 text-sm text-danger">
      <p className="font-medium">Please correct these fields:</p>
      <ul className="mt-1 list-disc space-y-1 pl-5">
        {errors.map((error) => (
          <li key={`${error.field}-${error.message}`}>
            {error.label}: {error.message}
          </li>
        ))}
      </ul>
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
