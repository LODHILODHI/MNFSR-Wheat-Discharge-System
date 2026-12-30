"use client";

import { useEffect, useState, useTransition } from "react";
import { useActionState } from "react";
import { createDispatchAction } from "@/app/actions/dispatch";
import { QuantityEntryFields } from "@/components/quantity-entry-fields";
import { SectionTitle } from "@/components/ui";
import { isCnic } from "@/lib/cnic";
import { todayInKarachi } from "@/lib/datetime";
import { PAKISTAN_PROVINCES } from "@/lib/pakistan";
import { isPakistanMobile } from "@/lib/phone";
import {
  emptyQuantityEntry,
  formatEnteredQuantity,
  resolveQuantityEntry,
  type QuantityEntryState,
} from "@/lib/quantity-entry";
import { formatPreviewKg, formatPreviewMt } from "@/lib/stock-format";

type WarehouseOption = { id: string; name: string; code: string };
type BalanceOption = {
  warehouseId: string;
  wheatType: "LOCAL" | "IMPORTED";
  bagWeightKg: string;
  bags: number;
  quantityKg: string;
};
type FieldErrors = Record<string, string[] | undefined>;

const PHOTO_FIELDS = [
  { name: "cnicImage", label: "Driver CNIC image" },
  { name: "licenceImage", label: "Driver licence image" },
  { name: "vehicleFront", label: "Vehicle front" },
  { name: "vehicleBack", label: "Vehicle back" },
  { name: "vehicleLeft", label: "Vehicle left" },
  { name: "vehicleRight", label: "Vehicle right" },
] as const;

const FIELD_LABELS: Record<string, string> = {
  warehouseId: "Warehouse",
  wheatType: "Wheat type",
  requestedQuantity: "Requested quantity",
  requestedUnit: "Requested quantity unit",
  requestedBagWeightKg: "Requested bag weight",
  requestedBags: "Requested bags",
  requestReference: "Request reference",
  requestDate: "Request date",
  overReleaseRemark: "Over-release remark",
  destinationPlace: "Place",
  destinationProvince: "Province",
  destinationDistrict: "District",
  destinationAddress: "Address",
  receiverName: "Receiver name",
  receiverPhone: "Receiver phone",
  vehicleRegistration: "Vehicle registration",
  vehicleType: "Vehicle type",
  transporter: "Transporter",
  driverName: "Driver name",
  driverCnic: "Driver CNIC",
  driverPhone: "Driver phone",
  licenceNumber: "Licence number",
  licenceExpiry: "Licence expiry",
  plateVisibleConfirmed: "Number plate confirmation",
  releasedQuantity: "Released quantity",
  releasedUnit: "Released quantity unit",
  releasedBagWeightKg: "Released bag weight",
  releasedBags: "Released bags",
  confirmLocked: "Confirmation",
  cnicImage: "Driver CNIC image",
  licenceImage: "Driver licence image",
  vehicleFront: "Vehicle front",
  vehicleBack: "Vehicle back",
  vehicleLeft: "Vehicle left",
  vehicleRight: "Vehicle right",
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

export function StockOutForm({
  warehouses,
  balances,
  lockedWarehouseId,
}: {
  warehouses: WarehouseOption[];
  balances: BalanceOption[];
  lockedWarehouseId?: string;
}) {
  const [state, formAction] = useActionState(createDispatchAction, undefined);
  const [pending, startTransition] = useTransition();
  const [preview, setPreview] = useState(false);
  const [warehouseId, setWarehouseId] = useState(lockedWarehouseId ?? "");
  const [wheatType, setWheatType] = useState<"LOCAL" | "IMPORTED" | "">("");
  const [requestedEntry, setRequestedEntry] = useState<QuantityEntryState>(emptyQuantityEntry());
  const [releasedEntry, setReleasedEntry] = useState<QuantityEntryState>(emptyQuantityEntry());
  const [requestReference, setRequestReference] = useState("");
  const [requestDate, setRequestDate] = useState("");
  const [overReleaseRemark, setOverReleaseRemark] = useState("");
  const [destinationPlace, setDestinationPlace] = useState("");
  const [destinationProvince, setDestinationProvince] = useState("");
  const [destinationDistrict, setDestinationDistrict] = useState("");
  const [destinationAddress, setDestinationAddress] = useState("");
  const [receiverName, setReceiverName] = useState("");
  const [receiverPhone, setReceiverPhone] = useState("");
  const [vehicleRegistration, setVehicleRegistration] = useState("");
  const [vehicleType, setVehicleType] = useState("");
  const [transporter, setTransporter] = useState("");
  const [driverName, setDriverName] = useState("");
  const [driverCnic, setDriverCnic] = useState("");
  const [driverPhone, setDriverPhone] = useState("");
  const [licenceNumber, setLicenceNumber] = useState("");
  const [licenceExpiry, setLicenceExpiry] = useState("");
  const [plateVisible, setPlateVisible] = useState(false);
  const [confirmLocked, setConfirmLocked] = useState(false);
  const [photos, setPhotos] = useState<Record<string, File | null>>({});
  const [clientErrors, setClientErrors] = useState<FieldErrors>({});

  const requestedResolved = resolveQuantityEntry(requestedEntry, { label: "Requested quantity" });
  const releasedResolved = resolveQuantityEntry(releasedEntry, { label: "Released quantity" });
  const requestedKg = requestedResolved.ok ? requestedResolved.kg : 0;
  const releasedKg = releasedResolved.ok ? releasedResolved.kg : 0;
  const differenceKg =
    requestedResolved.ok && releasedResolved.ok ? releasedKg - requestedKg : 0;

  const visibleBalances = balances.filter(
    (balance) =>
      balance.warehouseId === warehouseId &&
      (!wheatType || balance.wheatType === wheatType),
  );
  const availableKg = visibleBalances.reduce(
    (sum, balance) => sum + Number(balance.quantityKg),
    0,
  );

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
    if (!requestedResolved.ok) {
      next.requestedQuantity = [requestedResolved.message];
    }
    if (!releasedResolved.ok) {
      next.releasedQuantity = [releasedResolved.message];
    }
    if (requestDate && !/^\d{4}-\d{2}-\d{2}$/.test(requestDate)) {
      next.requestDate = ["Enter a valid request date."];
    }
    if (differenceKg > 0 && overReleaseRemark.trim().length === 0) {
      next.overReleaseRemark = ["Add a remark when released quantity is more than requested."];
    }
    if (destinationPlace.trim().length < 2) next.destinationPlace = ["Destination place is required."];
    if (!PAKISTAN_PROVINCES.includes(destinationProvince as (typeof PAKISTAN_PROVINCES)[number])) {
      next.destinationProvince = ["Select a destination province."];
    }
    if (destinationDistrict.trim().length < 2) {
      next.destinationDistrict = ["Destination district is required."];
    }
    if (destinationAddress.trim().length < 5) {
      next.destinationAddress = ["Destination address is required."];
    }
    if (receiverName.trim().length < 2) next.receiverName = ["Receiver name is required."];
    if (!isPakistanMobile(receiverPhone)) {
      next.receiverPhone = ["Enter a valid mobile number, for example 03001234567."];
    }
    if (vehicleRegistration.trim().length < 3) {
      next.vehicleRegistration = ["Vehicle registration is required."];
    }
    if (vehicleType.trim().length < 2) next.vehicleType = ["Vehicle type is required."];
    if (transporter.trim().length < 2) next.transporter = ["Transporter is required."];
    if (driverName.trim().length < 2) next.driverName = ["Driver name is required."];
    if (!isCnic(driverCnic)) {
      next.driverCnic = ["CNIC must be in the format 00000-0000000-0."];
    }
    if (!isPakistanMobile(driverPhone)) {
      next.driverPhone = ["Enter a valid mobile number, for example 03001234567."];
    }
    if (licenceNumber.trim().length < 3) next.licenceNumber = ["Licence number is required."];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(licenceExpiry)) {
      next.licenceExpiry = ["Enter a valid licence expiry date."];
    } else if (licenceExpiry < todayInKarachi()) {
      next.licenceExpiry = ["Expired licences cannot be used."];
    }
    for (const photo of PHOTO_FIELDS) {
      const file = photos[photo.name];
      if (!file || file.size === 0) {
        next[photo.name] = [`${photo.label} is required.`];
      } else if (file.size > 5 * 1024 * 1024) {
        next[photo.name] = [`${photo.label} is larger than 5 MB.`];
      } else if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        next[photo.name] = [`${photo.label} must be a JPEG, PNG, or WebP image.`];
      }
    }
    if (!plateVisible) {
      next.plateVisibleConfirmed = [
        "Confirm that the number plate is visible in the front and back photos.",
      ];
    }
    return next;
  }

  function submitStockOut() {
    if (!confirmLocked) {
      setClientErrors({
        confirmLocked: ["Confirm that this Stock Out cannot be edited after submit."],
      });
      return;
    }

    const formData = new FormData();
    formData.set("warehouseId", warehouseId);
    formData.set("wheatType", wheatType);
    formData.set("requestedUnit", requestedEntry.unit);
    formData.set("requestedQuantity", requestedEntry.quantity);
    formData.set("requestedBagWeightKg", requestedEntry.bagWeightKg);
    formData.set("requestedBags", requestedEntry.bags);
    formData.set("releasedUnit", releasedEntry.unit);
    formData.set("releasedQuantity", releasedEntry.quantity);
    formData.set("releasedBagWeightKg", releasedEntry.bagWeightKg);
    formData.set("releasedBags", releasedEntry.bags);
    formData.set("requestReference", requestReference);
    formData.set("requestDate", requestDate);
    formData.set("overReleaseRemark", differenceKg > 0 ? overReleaseRemark : "");
    formData.set("destinationPlace", destinationPlace);
    formData.set("destinationProvince", destinationProvince);
    formData.set("destinationDistrict", destinationDistrict);
    formData.set("destinationAddress", destinationAddress);
    formData.set("receiverName", receiverName);
    formData.set("receiverPhone", receiverPhone);
    formData.set("vehicleRegistration", vehicleRegistration);
    formData.set("vehicleType", vehicleType);
    formData.set("transporter", transporter);
    formData.set("driverName", driverName);
    formData.set("driverCnic", driverCnic);
    formData.set("driverPhone", driverPhone);
    formData.set("licenceNumber", licenceNumber);
    formData.set("licenceExpiry", licenceExpiry);
    if (plateVisible) formData.set("plateVisibleConfirmed", "yes");
    formData.set("confirmLocked", "yes");
    for (const photo of PHOTO_FIELDS) {
      const file = photos[photo.name];
      if (file) formData.set(photo.name, file);
    }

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
        submitStockOut();
      }}
    >
      <div className={preview ? "hidden" : "space-y-5"}>
        {listedErrors.length > 0 ? <ErrorSummary errors={listedErrors} /> : null}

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
            <div className="md:col-span-2">
              <QuantityEntryFields
                idPrefix="requested"
                label="Requested quantity"
                value={requestedEntry}
                onChange={setRequestedEntry}
                error={firstError(errors, "requestedQuantity")}
              />
            </div>
            <Field
              id="requestReference"
              label="Request reference"
              value={requestReference}
              onChange={setRequestReference}
              error={firstError(errors, "requestReference")}
            />
            <Field
              id="requestDate"
              label="Request date"
              type="date"
              value={requestDate}
              onChange={setRequestDate}
              error={firstError(errors, "requestDate")}
            />
          </div>
          {warehouseId && wheatType && visibleBalances.length > 0 ? (
            <div className="mt-4 rounded-2xl bg-mint/70 px-4 py-3 text-sm">
              <p className="font-medium">Available GOOD stock</p>
              <p className="mt-2 text-muted">
                {wheatType === "LOCAL" ? "Local" : "Imported"} ·{" "}
                {formatPreviewMt(availableKg)} · {formatPreviewKg(availableKg)}
              </p>
            </div>
          ) : (
            <p className="mt-4 text-sm text-muted">
              Select a wheat type to see available GOOD stock.
            </p>
          )}
        </section>

        <section className="card space-y-3 p-6">
          <SectionTitle
            step="Step 2"
            title="Released quantity"
            description="Enter kg, MT, or bags. Bag weight is recorded when you choose bags. Stock is deducted by total kilograms."
          />
          <QuantityEntryFields
            idPrefix="released"
            label="Released quantity"
            value={releasedEntry}
            onChange={setReleasedEntry}
            error={firstError(errors, "releasedQuantity")}
          />
          <div className="rounded-2xl bg-mint px-4 py-3 text-sm">
            Requested {requestedKg.toFixed(3)} kg · Released {releasedKg.toFixed(3)} kg · Difference{" "}
            {differenceKg.toFixed(3)} kg
          </div>
          {differenceKg > 0 ? (
            <Field
              id="overReleaseRemark"
              label="Over-release remark"
              hint="Required because released quantity is more than requested."
              value={overReleaseRemark}
              onChange={setOverReleaseRemark}
              error={firstError(errors, "overReleaseRemark")}
            />
          ) : null}
        </section>

        <section className="card p-6">
          <SectionTitle step="Step 3" title="Destination" />
          <div className="grid gap-4 md:grid-cols-2">
            <Field
              id="destinationPlace"
              label="Place"
              value={destinationPlace}
              onChange={setDestinationPlace}
              error={firstError(errors, "destinationPlace")}
            />
            <div>
              <label htmlFor="destinationProvince" className="mb-1 block text-sm font-medium">
                Province
              </label>
              <select
                id="destinationProvince"
                name="destinationProvince"
                className="field"
                value={destinationProvince}
                aria-invalid={Boolean(firstError(errors, "destinationProvince"))}
                onChange={(event) => setDestinationProvince(event.target.value)}
              >
                <option value="">Select province</option>
                {PAKISTAN_PROVINCES.map((province) => (
                  <option key={province} value={province}>
                    {province}
                  </option>
                ))}
              </select>
              <FieldError message={firstError(errors, "destinationProvince")} />
            </div>
            <Field
              id="destinationDistrict"
              label="District"
              value={destinationDistrict}
              onChange={setDestinationDistrict}
              error={firstError(errors, "destinationDistrict")}
            />
            <Field
              id="receiverName"
              label="Receiver name"
              value={receiverName}
              onChange={setReceiverName}
              error={firstError(errors, "receiverName")}
            />
            <Field
              id="receiverPhone"
              label="Receiver phone"
              placeholder="03001234567"
              value={receiverPhone}
              onChange={setReceiverPhone}
              error={firstError(errors, "receiverPhone")}
            />
            <div className="md:col-span-2">
              <label htmlFor="destinationAddress" className="mb-1 block text-sm font-medium">
                Address
              </label>
              <textarea
                id="destinationAddress"
                name="destinationAddress"
                className="field"
                value={destinationAddress}
                aria-invalid={Boolean(firstError(errors, "destinationAddress"))}
                onChange={(event) => setDestinationAddress(event.target.value)}
              />
              <FieldError message={firstError(errors, "destinationAddress")} />
            </div>
          </div>
        </section>

        <section className="card p-6">
          <SectionTitle step="Step 4" title="Vehicle and driver" />
          <div className="grid gap-4 md:grid-cols-2">
            <Field
              id="vehicleRegistration"
              label="Vehicle registration"
              value={vehicleRegistration}
              onChange={setVehicleRegistration}
              error={firstError(errors, "vehicleRegistration")}
            />
            <Field
              id="vehicleType"
              label="Vehicle type"
              value={vehicleType}
              onChange={setVehicleType}
              error={firstError(errors, "vehicleType")}
            />
            <Field
              id="transporter"
              label="Transporter"
              value={transporter}
              onChange={setTransporter}
              error={firstError(errors, "transporter")}
            />
            <Field
              id="driverName"
              label="Driver name"
              value={driverName}
              onChange={setDriverName}
              error={firstError(errors, "driverName")}
            />
            <Field
              id="driverCnic"
              label="Driver CNIC"
              placeholder="00000-0000000-0"
              value={driverCnic}
              onChange={setDriverCnic}
              error={firstError(errors, "driverCnic")}
            />
            <Field
              id="driverPhone"
              label="Driver phone"
              placeholder="03001234567"
              value={driverPhone}
              onChange={setDriverPhone}
              error={firstError(errors, "driverPhone")}
            />
            <Field
              id="licenceNumber"
              label="Licence number"
              value={licenceNumber}
              onChange={setLicenceNumber}
              error={firstError(errors, "licenceNumber")}
            />
            <Field
              id="licenceExpiry"
              label="Licence expiry"
              type="date"
              value={licenceExpiry}
              onChange={setLicenceExpiry}
              error={firstError(errors, "licenceExpiry")}
            />
          </div>
        </section>

        <section className="card space-y-4 p-6">
          <SectionTitle
            step="Step 5"
            title="Photos"
            description="CNIC, licence, and all four vehicle sides are required. Use the camera on a phone if needed."
          />
          {PHOTO_FIELDS.map((photo) => (
            <PhotoField
              key={photo.name}
              name={photo.name}
              label={photo.label}
              file={photos[photo.name] ?? null}
              error={firstError(errors, photo.name)}
              onChange={(file) =>
                setPhotos((current) => ({ ...current, [photo.name]: file }))
              }
            />
          ))}
          <label
            className={`flex items-start gap-2 rounded-2xl px-3 py-2 text-sm ${
              firstError(errors, "plateVisibleConfirmed") ? "field-invalid" : ""
            }`}
          >
            <input
              type="checkbox"
              name="plateVisibleConfirmed"
              value="yes"
              className="mt-1"
              checked={plateVisible}
              onChange={(event) => setPlateVisible(event.target.checked)}
            />
            <span>The number plate is visible in the front and back photos.</span>
          </label>
          <FieldError message={firstError(errors, "plateVisibleConfirmed")} />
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
            <PreviewItem
              label="Requested"
              value={requestedResolved.ok ? formatEnteredQuantity(requestedResolved) : "—"}
            />
            <PreviewItem
              label="Released"
              value={releasedResolved.ok ? formatEnteredQuantity(releasedResolved) : "—"}
            />
            <PreviewItem label="Difference" value={`${differenceKg.toFixed(3)} kg`} />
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
            <span>I confirm this Stock Out is correct and cannot be edited after submit.</span>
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
              {pending ? "Saving Stock Out..." : "Submit Stock Out"}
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
  hint,
  value,
  onChange,
  error,
}: {
  id: string;
  label: string;
  type?: string;
  placeholder?: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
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
        className="field"
        value={value}
        aria-invalid={Boolean(error)}
        onChange={(event) => onChange(event.target.value)}
      />
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
      <FieldError message={error} />
    </div>
  );
}

function PhotoField({
  name,
  label,
  file,
  error,
  onChange,
}: {
  name: string;
  label: string;
  file: File | null;
  error?: string;
  onChange: (file: File | null) => void;
}) {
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
        aria-invalid={Boolean(error)}
        className={`block w-full rounded-2xl border border-dashed bg-[#f7fbf8] px-4 py-3 text-sm ${
          error ? "field-invalid" : "border-line"
        }`}
        onChange={(event) => onChange(event.target.files?.[0] ?? null)}
      />
      {file ? <p className="mt-1 text-xs text-muted">Selected: {file.name}</p> : null}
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
