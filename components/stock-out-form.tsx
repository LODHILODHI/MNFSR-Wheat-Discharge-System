"use client";

import { useEffect, useState, useTransition } from "react";
import { useActionState } from "react";
import { createDispatchAction, updateDispatchAction } from "@/app/actions/dispatch";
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
type VehicleDraft = {
  id: string;
  quantity: QuantityEntryState;
  vehicleRegistration: string;
  vehicleType: string;
  transporter: string;
  driverName: string;
  driverCnic: string;
  driverPhone: string;
  licenceNumber: string;
  licenceExpiry: string;
  plateVisible: boolean;
  photos: Record<string, File | null>;
};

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
  destinationPlace: "Place",
  destinationProvince: "Province",
  destinationDistrict: "District",
  destinationAddress: "Address",
  receiverName: "Receiver name",
  receiverPhone: "Receiver phone",
  releasedQuantity: "Released quantity",
  releasedUnit: "Released quantity unit",
  releasedBagWeightKg: "Released bag weight",
  releasedBags: "Released bags",
  vehicles: "Vehicles",
  dispatchDate: "Stock Out date",
  confirmLocked: "Confirmation",
};

export type StockOutFormInitial = {
  warehouseId: string;
  wheatType: "LOCAL" | "IMPORTED";
  dispatchDate: string;
  released: QuantityEntryState;
  destinationPlace: string;
  destinationProvince: string;
  destinationDistrict: string;
  destinationAddress: string;
  receiverName: string;
  receiverPhone: string;
  vehicles: Array<{
    quantity: QuantityEntryState;
    vehicleRegistration: string;
    vehicleType: string;
    transporter: string;
    driverName: string;
    driverCnic: string;
    driverPhone: string;
    licenceNumber: string;
    licenceExpiry: string;
    plateVisible: boolean;
  }>;
};

function emptyVehicle(id: string): VehicleDraft {
  return {
    id,
    quantity: emptyQuantityEntry(),
    vehicleRegistration: "",
    vehicleType: "",
    transporter: "",
    driverName: "",
    driverCnic: "",
    driverPhone: "",
    licenceNumber: "",
    licenceExpiry: "",
    plateVisible: false,
    photos: {},
  };
}

function nextVehicleId(vehicles: VehicleDraft[]) {
  const used = new Set(vehicles.map((vehicle) => vehicle.id));
  let next = 1;
  while (used.has(`vehicle-${next}`)) {
    next += 1;
  }
  return `vehicle-${next}-${Date.now()}`;
}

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
  requireAllFields = true,
  today,
  dispatchId,
  initial,
  photosOptional = false,
}: {
  warehouses: WarehouseOption[];
  balances: BalanceOption[];
  lockedWarehouseId?: string;
  requireAllFields?: boolean;
  today: string;
  dispatchId?: string;
  initial?: StockOutFormInitial;
  photosOptional?: boolean;
}) {
  const [state, formAction] = useActionState(
    dispatchId ? updateDispatchAction : createDispatchAction,
    undefined,
  );
  const [pending, startTransition] = useTransition();
  const [preview, setPreview] = useState(false);
  const [warehouseId, setWarehouseId] = useState(initial?.warehouseId ?? lockedWarehouseId ?? "");
  const [wheatType, setWheatType] = useState<"LOCAL" | "IMPORTED" | "">(initial?.wheatType ?? "");
  const [dispatchDate, setDispatchDate] = useState(initial?.dispatchDate ?? today);
  const [releasedEntry, setReleasedEntry] = useState<QuantityEntryState>(
    initial?.released ?? emptyQuantityEntry(),
  );
  const [destinationPlace, setDestinationPlace] = useState(initial?.destinationPlace ?? "");
  const [destinationProvince, setDestinationProvince] = useState(initial?.destinationProvince ?? "");
  const [destinationDistrict, setDestinationDistrict] = useState(initial?.destinationDistrict ?? "");
  const [destinationAddress, setDestinationAddress] = useState(initial?.destinationAddress ?? "");
  const [receiverName, setReceiverName] = useState(initial?.receiverName ?? "");
  const [receiverPhone, setReceiverPhone] = useState(initial?.receiverPhone ?? "");
  const [vehicles, setVehicles] = useState<VehicleDraft[]>(() =>
    initial?.vehicles.length
      ? initial.vehicles.map((vehicle, index) => ({
          id: `vehicle-${index + 1}`,
          quantity: vehicle.quantity,
          vehicleRegistration: vehicle.vehicleRegistration,
          vehicleType: vehicle.vehicleType,
          transporter: vehicle.transporter,
          driverName: vehicle.driverName,
          driverCnic: vehicle.driverCnic,
          driverPhone: vehicle.driverPhone,
          licenceNumber: vehicle.licenceNumber,
          licenceExpiry: vehicle.licenceExpiry,
          plateVisible: vehicle.plateVisible,
          photos: {},
        }))
      : [emptyVehicle("vehicle-1")],
  );
  const [expandedVehicleId, setExpandedVehicleId] = useState<string | null>(
    initial?.vehicles.length ? "vehicle-1" : "vehicle-1",
  );
  const [confirmLocked, setConfirmLocked] = useState(false);
  const [clientErrors, setClientErrors] = useState<FieldErrors>({});

  const releasedResolved = resolveQuantityEntry(releasedEntry, { label: "Released quantity" });
  const releasedKg = releasedResolved.ok ? releasedResolved.kg : 0;
  const vehicleQuantities = vehicles.map((vehicle, index) =>
    resolveQuantityEntry(vehicle.quantity, { label: `Vehicle ${index + 1} quantity` }),
  );
  const vehicleKgTotal = vehicleQuantities.reduce(
    (sum, quantity) => sum + (quantity.ok ? quantity.kg : 0),
    0,
  );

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

  function isVehicleExpanded(id: string) {
    return expandedVehicleId === id;
  }

  function toggleVehicle(id: string) {
    setExpandedVehicleId((current) => (current === id ? null : id));
  }

  function addVehicle() {
    setVehicles((current) => {
      if (current.length >= 10) return current;
      const nextVehicle = emptyVehicle(nextVehicleId(current));
      setExpandedVehicleId(nextVehicle.id);
      return [...current, nextVehicle];
    });
  }

  function removeVehicle(id: string) {
    setVehicles((current) => (current.length <= 1 ? current : current.filter((vehicle) => vehicle.id !== id)));
    setExpandedVehicleId((current) => (current === id ? null : current));
  }

  function updateVehicle(index: number, patch: Partial<VehicleDraft>) {
    setVehicles((current) =>
      current.map((vehicle, vehicleIndex) =>
        vehicleIndex === index ? { ...vehicle, ...patch } : vehicle,
      ),
    );
  }

  function vehiclesForStockOut() {
    if (requireAllFields || vehicles.length !== 1 || !releasedResolved.ok) return vehicles;
    const only = vehicles[0];
    const current = resolveQuantityEntry(only.quantity, { label: "Vehicle 1 quantity" });
    if (current.ok && current.kg > 0) return vehicles;
    const blank =
      only.quantity.unit === "BAGS"
        ? !only.quantity.bagWeightKg.trim() && !only.quantity.bags.trim()
        : !only.quantity.quantity.trim();
    if (!blank) return vehicles;
    return [{ ...only, quantity: { ...releasedEntry } }];
  }

  function validateBeforeReview() {
    const next: FieldErrors = {};
    const reviewVehicles = vehiclesForStockOut();
    const reviewQuantities = reviewVehicles.map((vehicle, index) =>
      resolveQuantityEntry(vehicle.quantity, { label: `Vehicle ${index + 1} quantity` }),
    );
    const reviewKgTotal = reviewQuantities.reduce(
      (sum, quantity) => sum + (quantity.ok ? quantity.kg : 0),
      0,
    );
    if (!warehouseId) next.warehouseId = ["Select a warehouse."];
    if (!wheatType) next.wheatType = ["Select Local or Imported wheat."];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dispatchDate)) {
      next.dispatchDate = ["Enter a valid Stock Out date."];
    } else if (dispatchDate > today) {
      next.dispatchDate = ["Stock Out date cannot be in the future."];
    }
    if (!releasedResolved.ok) {
      next.releasedQuantity = [releasedResolved.message];
    }
    if (requireAllFields && destinationPlace.trim().length < 2) {
      next.destinationPlace = ["Destination place is required."];
    }
    if (
      (requireAllFields || destinationProvince) &&
      !PAKISTAN_PROVINCES.includes(destinationProvince as (typeof PAKISTAN_PROVINCES)[number])
    ) {
      next.destinationProvince = ["Select a destination province."];
    }
    if (requireAllFields && destinationDistrict.trim().length < 2) {
      next.destinationDistrict = ["Destination district is required."];
    }
    if (requireAllFields && destinationAddress.trim().length < 5) {
      next.destinationAddress = ["Destination address is required."];
    }
    if (requireAllFields && receiverName.trim().length < 2) {
      next.receiverName = ["Receiver name is required."];
    }
    if ((requireAllFields || receiverPhone.trim()) && !isPakistanMobile(receiverPhone)) {
      next.receiverPhone = ["Enter a valid mobile number, for example 03001234567."];
    }

    if (reviewVehicles.length < 1 || reviewVehicles.length > 10) {
      next.vehicles = ["Add between 1 and 10 vehicles."];
    }

    const vehicleMessages: string[] = [];
    reviewVehicles.forEach((vehicle, index) => {
      const label = `Vehicle ${index + 1}`;
      const quantity = reviewQuantities[index];
      if (!quantity.ok) vehicleMessages.push(quantity.message);
      if (requireAllFields && vehicle.vehicleRegistration.trim().length < 3) {
        vehicleMessages.push(`${label} registration is required.`);
      }
      if (requireAllFields && vehicle.vehicleType.trim().length < 2) {
        vehicleMessages.push(`${label} type is required.`);
      }
      if (requireAllFields && vehicle.transporter.trim().length < 2) {
        vehicleMessages.push(`${label} transporter is required.`);
      }
      if (requireAllFields && vehicle.driverName.trim().length < 2) {
        vehicleMessages.push(`${label} driver name is required.`);
      }
      if ((requireAllFields || vehicle.driverCnic.trim()) && !isCnic(vehicle.driverCnic)) {
        vehicleMessages.push(`${label} CNIC must be in the format 00000-0000000-0.`);
      }
      if ((requireAllFields || vehicle.driverPhone.trim()) && !isPakistanMobile(vehicle.driverPhone)) {
        vehicleMessages.push(`${label} driver phone must be a valid mobile number.`);
      }
      if (requireAllFields && vehicle.licenceNumber.trim().length < 3) {
        vehicleMessages.push(`${label} licence number is required.`);
      }
      if (requireAllFields && !/^\d{4}-\d{2}-\d{2}$/.test(vehicle.licenceExpiry)) {
        vehicleMessages.push(`${label} licence expiry is required.`);
      } else if (vehicle.licenceExpiry && !/^\d{4}-\d{2}-\d{2}$/.test(vehicle.licenceExpiry)) {
        vehicleMessages.push(`${label} licence expiry is invalid.`);
      } else if (!dispatchId && vehicle.licenceExpiry && vehicle.licenceExpiry < todayInKarachi()) {
        vehicleMessages.push(`${label} licence has expired.`);
      }
      for (const photo of PHOTO_FIELDS) {
        const file = vehicle.photos[photo.name];
        if (!file || file.size === 0) {
          if (requireAllFields && !photosOptional) {
            vehicleMessages.push(`${label} ${photo.label} is required.`);
          }
        } else if (file.size > 5 * 1024 * 1024) {
          vehicleMessages.push(`${label} ${photo.label} is larger than 5 MB.`);
        } else if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
          vehicleMessages.push(`${label} ${photo.label} must be a JPEG, PNG, or WebP image.`);
        }
      }
      if (requireAllFields && !vehicle.plateVisible) {
        vehicleMessages.push(`${label} needs the number plate visible in the front and back photos.`);
      }
    });

    if (releasedResolved.ok && reviewKgTotal !== releasedKg) {
      vehicleMessages.push(
        `Vehicle quantities must add up to the released quantity of ${releasedKg.toFixed(3)} kg.`,
      );
    }
    if (vehicleMessages.length > 0) {
      next.vehicles = vehicleMessages;
      const firstIncomplete = reviewVehicles.find((vehicle, index) => {
        const quantity = reviewQuantities[index];
        return (
          !quantity.ok ||
          (requireAllFields && vehicle.vehicleRegistration.trim().length < 3) ||
          (requireAllFields && vehicle.vehicleType.trim().length < 2) ||
          (requireAllFields && vehicle.transporter.trim().length < 2) ||
          (requireAllFields && vehicle.driverName.trim().length < 2) ||
          ((requireAllFields || vehicle.driverCnic.trim()) && !isCnic(vehicle.driverCnic)) ||
          ((requireAllFields || vehicle.driverPhone.trim()) && !isPakistanMobile(vehicle.driverPhone)) ||
          (requireAllFields && vehicle.licenceNumber.trim().length < 3) ||
          (requireAllFields && !/^\d{4}-\d{2}-\d{2}$/.test(vehicle.licenceExpiry)) ||
          Boolean(!dispatchId && vehicle.licenceExpiry && vehicle.licenceExpiry < todayInKarachi()) ||
          (requireAllFields &&
            !photosOptional &&
            PHOTO_FIELDS.some((photo) => !vehicle.photos[photo.name] || vehicle.photos[photo.name]?.size === 0)) ||
          (requireAllFields && !vehicle.plateVisible)
        );
      });
      if (firstIncomplete) {
        setExpandedVehicleId(firstIncomplete.id);
      }
    }
    return next;
  }

  function submitStockOut() {
    if (!confirmLocked) {
      setClientErrors({
        confirmLocked: ["Confirm that this Stock Out is correct."],
      });
      return;
    }

    const formData = new FormData();
    const submitVehicles = vehiclesForStockOut();
    if (dispatchId) formData.set("dispatchId", dispatchId);
    formData.set("warehouseId", warehouseId);
    formData.set("wheatType", wheatType);
    formData.set("dispatchDate", dispatchDate);
    formData.set("releasedUnit", releasedEntry.unit);
    formData.set("releasedQuantity", releasedEntry.quantity);
    formData.set("releasedBagWeightKg", releasedEntry.bagWeightKg);
    formData.set("releasedBags", releasedEntry.bags);
    formData.set("destinationPlace", destinationPlace);
    formData.set("destinationProvince", destinationProvince);
    formData.set("destinationDistrict", destinationDistrict);
    formData.set("destinationAddress", destinationAddress);
    formData.set("receiverName", receiverName);
    formData.set("receiverPhone", receiverPhone);
    formData.set(
      "vehicles",
      JSON.stringify(
        submitVehicles.map((vehicle) => ({
          quantityUnit: vehicle.quantity.unit,
          quantity: vehicle.quantity.quantity,
          bagWeightKg: vehicle.quantity.bagWeightKg,
          bags: vehicle.quantity.bags,
          vehicleRegistration: vehicle.vehicleRegistration,
          vehicleType: vehicle.vehicleType,
          transporter: vehicle.transporter,
          driverName: vehicle.driverName,
          driverCnic: vehicle.driverCnic,
          driverPhone: vehicle.driverPhone,
          licenceNumber: vehicle.licenceNumber,
          licenceExpiry: vehicle.licenceExpiry,
          plateVisibleConfirmed: vehicle.plateVisible ? "yes" : "",
        })),
      ),
    );
    formData.set("confirmLocked", "yes");
    submitVehicles.forEach((vehicle, index) => {
      for (const photo of PHOTO_FIELDS) {
        const file = vehicle.photos[photo.name];
        if (file) formData.set(`vehicle-${index}-${photo.name}`, file);
      }
    });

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
            title="Wheat and released quantity"
            description="One Stock Out is one wheat type for one destination. Enter the released quantity in kg, MT, or bags."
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
            <Field
              id="dispatchDate"
              label="Stock Out date"
              type="date"
              value={dispatchDate}
              onChange={setDispatchDate}
              error={firstError(errors, "dispatchDate")}
              max={today}
            />
            <div className="md:col-span-2">
              <QuantityEntryFields
                idPrefix="released"
                label="Released quantity"
                value={releasedEntry}
                onChange={setReleasedEntry}
                error={firstError(errors, "releasedQuantity")}
              />
            </div>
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

        <section className="card p-6">
          <SectionTitle step="Step 2" title="Destination" />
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

        <section className="card space-y-4 p-6">
          <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
            <SectionTitle
              step="Step 3"
              title="Vehicles"
              description={
                requireAllFields
                  ? "Add each vehicle that will carry this release. Vehicle quantities must add up to the full released quantity, and each vehicle needs its own photos."
                  : "Add each vehicle that will carry this release. Vehicle quantities must add up to the full released quantity. Other vehicle details and photos are optional."
              }
            />
            {vehicles.length < 10 ? (
              <button type="button" className="btn btn-secondary shrink-0" onClick={addVehicle}>
                Add vehicle
              </button>
            ) : (
              <p className="text-sm text-muted">A Stock Out can include at most 10 vehicles.</p>
            )}
          </div>
          <div className="rounded-2xl bg-mint px-4 py-3 text-sm">
            Released {releasedKg.toFixed(3)} kg · Vehicles {vehicleKgTotal.toFixed(3)} kg · Remaining{" "}
            {(releasedKg - vehicleKgTotal).toFixed(3)} kg
          </div>
          <FieldError message={firstError(errors, "vehicles")} />
          {vehicles.map((vehicle, index) => {
            const expanded = isVehicleExpanded(vehicle.id);
            const quantity = vehicleQuantities[index];
            const summary = [
              vehicle.vehicleRegistration.trim() || "Details pending",
              quantity.ok ? formatEnteredQuantity(quantity) : "Quantity pending",
            ].join(" · ");

            return (
              <div key={vehicle.id} className="rounded-2xl border border-line p-4">
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    aria-expanded={expanded}
                    onClick={() => toggleVehicle(vehicle.id)}
                  >
                    <svg
                      className={`h-4 w-4 shrink-0 transition-transform ${expanded ? "rotate-180" : ""}`}
                      viewBox="0 0 20 20"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      aria-hidden="true"
                    >
                      <path d="M5 7.5 10 12.5 15 7.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    <span>
                      <span className="block font-semibold">Vehicle {index + 1}</span>
                      <span className="block text-sm text-muted">{summary}</span>
                    </span>
                  </button>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => toggleVehicle(vehicle.id)}
                    >
                      {expanded ? "Collapse" : "Expand"}
                    </button>
                    {vehicles.length > 1 ? (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => removeVehicle(vehicle.id)}
                      >
                        Remove vehicle
                      </button>
                    ) : null}
                  </div>
                </div>
                <div className={expanded ? "mt-4 space-y-4" : "hidden"}>
                  <QuantityEntryFields
                    idPrefix={`vehicle-${index}`}
                    label={`Vehicle ${index + 1} quantity`}
                    value={vehicle.quantity}
                    onChange={(quantity) => updateVehicle(index, { quantity })}
                  />
                  <div className="grid gap-4 md:grid-cols-2">
                    <Field
                      id={`vehicle-${index}-registration`}
                      label="Vehicle registration"
                      value={vehicle.vehicleRegistration}
                      onChange={(vehicleRegistration) => updateVehicle(index, { vehicleRegistration })}
                    />
                    <Field
                      id={`vehicle-${index}-type`}
                      label="Vehicle type"
                      value={vehicle.vehicleType}
                      onChange={(vehicleType) => updateVehicle(index, { vehicleType })}
                    />
                    <Field
                      id={`vehicle-${index}-transporter`}
                      label="Transporter"
                      value={vehicle.transporter}
                      onChange={(transporter) => updateVehicle(index, { transporter })}
                    />
                    <Field
                      id={`vehicle-${index}-driverName`}
                      label="Driver name"
                      value={vehicle.driverName}
                      onChange={(driverName) => updateVehicle(index, { driverName })}
                    />
                    <Field
                      id={`vehicle-${index}-driverCnic`}
                      label="Driver CNIC"
                      placeholder="00000-0000000-0"
                      value={vehicle.driverCnic}
                      onChange={(driverCnic) => updateVehicle(index, { driverCnic })}
                    />
                    <Field
                      id={`vehicle-${index}-driverPhone`}
                      label="Driver phone"
                      placeholder="03001234567"
                      value={vehicle.driverPhone}
                      onChange={(driverPhone) => updateVehicle(index, { driverPhone })}
                    />
                    <Field
                      id={`vehicle-${index}-licenceNumber`}
                      label="Licence number"
                      value={vehicle.licenceNumber}
                      onChange={(licenceNumber) => updateVehicle(index, { licenceNumber })}
                    />
                    <Field
                      id={`vehicle-${index}-licenceExpiry`}
                      label="Licence expiry"
                      type="date"
                      value={vehicle.licenceExpiry}
                      onChange={(licenceExpiry) => updateVehicle(index, { licenceExpiry })}
                    />
                  </div>
                  {PHOTO_FIELDS.map((photo) => (
                    <PhotoField
                      key={photo.name}
                      name={`vehicle-${index}-${photo.name}`}
                      label={photo.label}
                      file={vehicle.photos[photo.name] ?? null}
                      onChange={(file) =>
                        updateVehicle(index, {
                          photos: { ...vehicle.photos, [photo.name]: file },
                        })
                      }
                      optional={!requireAllFields}
                    />
                  ))}
                  <label className="flex items-start gap-2 rounded-2xl px-3 py-2 text-sm">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={vehicle.plateVisible}
                      onChange={(event) => updateVehicle(index, { plateVisible: event.target.checked })}
                    />
                    <span>The number plate is visible in the front and back photos.</span>
                  </label>
                </div>
              </div>
            );
          })}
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
            description="Stock is deducted when this Stock Out is saved."
          />
          <dl className="grid gap-3 text-sm md:grid-cols-2">
            <PreviewItem label="Stock Out date" value={dispatchDate || "—"} />
            <PreviewItem label="Wheat type" value={wheatType || "—"} />
            <PreviewItem
              label="Released"
              value={releasedResolved.ok ? formatEnteredQuantity(releasedResolved) : "—"}
            />
            <PreviewItem label="Vehicles" value={String(vehicles.length)} />
            <PreviewItem
              label="Destination"
              value={
                destinationProvince
                  ? `${destinationPlace}, ${destinationDistrict}, ${destinationProvince}`
                  : "—"
              }
            />
          </dl>
          <ul className="mt-4 space-y-2 text-sm">
            {vehiclesForStockOut().map((vehicle, index) => {
              const quantity = resolveQuantityEntry(vehicle.quantity, {
                label: `Vehicle ${index + 1} quantity`,
              });
              return (
                <li key={vehicle.id} className="rounded-2xl bg-mint/60 px-4 py-3">
                  Vehicle {index + 1}: {vehicle.vehicleRegistration || "—"} ·{" "}
                  {quantity.ok ? formatEnteredQuantity(quantity) : "quantity missing"}
                </li>
              );
            })}
          </ul>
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
            <span>I confirm this Stock Out is correct.</span>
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
              {pending ? "Saving Stock Out..." : dispatchId ? "Save Stock Out" : "Submit Stock Out"}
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
        className="field"
        value={value}
        max={max}
        aria-invalid={Boolean(error)}
        onChange={(event) => onChange(event.target.value)}
      />
      <FieldError message={error} />
    </div>
  );
}

function PhotoField({
  name,
  label,
  file,
  onChange,
  optional = false,
}: {
  name: string;
  label: string;
  file: File | null;
  onChange: (file: File | null) => void;
  optional?: boolean;
}) {
  return (
    <div>
      <label htmlFor={name} className="mb-1 block text-sm font-medium">
        {label}
        {optional ? <span className="font-normal text-muted"> · Optional</span> : null}
      </label>
      <input
        id={name}
        name={name}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        className="block w-full rounded-2xl border border-dashed border-line bg-[#f7fbf8] px-4 py-3 text-sm"
        onChange={(event) => onChange(event.target.files?.[0] ?? null)}
      />
      {file ? <p className="mt-1 text-xs text-muted">Selected: {file.name}</p> : null}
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
