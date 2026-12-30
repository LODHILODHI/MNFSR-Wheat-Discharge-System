"use client";

import { useState, useTransition } from "react";
import { useActionState } from "react";
import { acknowledgeDispatchAction } from "@/app/actions/province";
import { QuantityEntryFields } from "@/components/quantity-entry-fields";
import {
  emptyQuantityEntry,
  resolveQuantityEntry,
  type QuantityEntryState,
} from "@/lib/quantity-entry";

type VehicleRow = {
  id: string;
  sortOrder: number;
  registration: string;
  sentKg: number;
  sentLabel: string;
};

type VehicleDraft = {
  dispatchVehicleId: string;
  received: QuantityEntryState;
  damaged: QuantityEntryState;
  reason: string;
};

export function ProvinceReceiptForm({
  dispatchId,
  vehicles,
}: {
  dispatchId: string;
  vehicles: VehicleRow[];
}) {
  const [state, formAction] = useActionState(acknowledgeDispatchAction, undefined);
  const [pending, startTransition] = useTransition();
  const [remarks, setRemarks] = useState("");
  const [confirmLocked, setConfirmLocked] = useState(false);
  const [drafts, setDrafts] = useState<VehicleDraft[]>(() =>
    vehicles.map((vehicle) => ({
      dispatchVehicleId: vehicle.id,
      received: emptyQuantityEntry(String(vehicle.sentKg)),
      damaged: emptyQuantityEntry("0"),
      reason: "",
    })),
  );
  const [clientError, setClientError] = useState<string | null>(null);

  function updateDraft(id: string, patch: Partial<VehicleDraft>) {
    setDrafts((current) =>
      current.map((draft) => (draft.dispatchVehicleId === id ? { ...draft, ...patch } : draft)),
    );
  }

  function submitReceipt() {
    const messages: string[] = [];
    for (const vehicle of vehicles) {
      const draft = drafts.find((item) => item.dispatchVehicleId === vehicle.id);
      if (!draft) {
        messages.push(`Vehicle ${vehicle.sortOrder} is missing.`);
        continue;
      }
      const received = resolveQuantityEntry(draft.received, {
        label: `Vehicle ${vehicle.sortOrder} received quantity`,
        allowZero: true,
      });
      const damaged = resolveQuantityEntry(draft.damaged, {
        label: `Vehicle ${vehicle.sortOrder} damaged quantity`,
        allowZero: true,
      });
      if (!received.ok) messages.push(received.message);
      if (!damaged.ok) messages.push(damaged.message);
      if (received.ok && received.kg > vehicle.sentKg) {
        messages.push(`Vehicle ${vehicle.sortOrder} received quantity cannot be more than the sent quantity.`);
      }
      if (received.ok && damaged.ok && damaged.kg > received.kg) {
        messages.push(`Vehicle ${vehicle.sortOrder} damaged quantity cannot be more than the received quantity.`);
      }
      if (
        received.ok &&
        damaged.ok &&
        (received.kg !== vehicle.sentKg || damaged.kg > 0) &&
        draft.reason.trim().length < 5
      ) {
        messages.push(
          `Vehicle ${vehicle.sortOrder} needs a reason when the received quantity is short or some wheat is damaged.`,
        );
      }
    }
    if (!confirmLocked) {
      messages.push("Confirm that this receipt cannot be edited after submit.");
    }
    if (messages.length > 0) {
      setClientError(messages[0]);
      return;
    }

    const formData = new FormData();
    formData.set("dispatchId", dispatchId);
    formData.set("remarks", remarks);
    formData.set("confirmLocked", "yes");
    formData.set(
      "vehicles",
      JSON.stringify(
        drafts.map((draft) => ({
          dispatchVehicleId: draft.dispatchVehicleId,
          receivedUnit: draft.received.unit,
          receivedQuantity: draft.received.quantity,
          receivedBagWeightKg: draft.received.bagWeightKg,
          receivedBags: draft.received.bags,
          damagedUnit: draft.damaged.unit,
          damagedQuantity: draft.damaged.quantity,
          damagedBagWeightKg: draft.damaged.bagWeightKg,
          damagedBags: draft.damaged.bags,
          reason: draft.reason,
        })),
      ),
    );
    setClientError(null);
    startTransition(() => {
      formAction(formData);
    });
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        submitReceipt();
      }}
    >
      {vehicles.map((vehicle) => {
        const draft = drafts.find((item) => item.dispatchVehicleId === vehicle.id);
        if (!draft) return null;
        return (
          <div key={vehicle.id} className="rounded-2xl border border-line p-4">
            <p className="font-semibold">Vehicle {vehicle.sortOrder}</p>
            <p className="mt-1 text-sm text-muted">
              {vehicle.registration || "Registration not recorded"} · Sent {vehicle.sentLabel}
            </p>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <QuantityEntryFields
                idPrefix={`received-${vehicle.id}`}
                label="Received quantity"
                value={draft.received}
                onChange={(received) => updateDraft(vehicle.id, { received })}
                allowZero
              />
              <QuantityEntryFields
                idPrefix={`damaged-${vehicle.id}`}
                label="Damaged quantity"
                value={draft.damaged}
                onChange={(damaged) => updateDraft(vehicle.id, { damaged })}
                allowZero
              />
            </div>
            <div className="mt-4">
              <label htmlFor={`reason-${vehicle.id}`} className="mb-1 block text-sm font-medium">
                Reason if short or damaged
              </label>
              <textarea
                id={`reason-${vehicle.id}`}
                className="field"
                value={draft.reason}
                onChange={(event) => updateDraft(vehicle.id, { reason: event.target.value })}
              />
              <p className="mt-1 text-xs text-muted">
                Required when received quantity is less than sent, or when any wheat is damaged.
              </p>
            </div>
          </div>
        );
      })}

      <div>
        <label htmlFor="receipt-remarks" className="mb-1 block text-sm font-medium">
          Remarks
        </label>
        <textarea
          id="receipt-remarks"
          className="field"
          value={remarks}
          onChange={(event) => setRemarks(event.target.value)}
        />
        <p className="mt-1 text-xs text-muted">Optional.</p>
      </div>

      <label className="flex items-start gap-2 rounded-2xl px-3 py-2 text-sm">
        <input
          type="checkbox"
          className="mt-1"
          checked={confirmLocked}
          onChange={(event) => setConfirmLocked(event.target.checked)}
        />
        <span>I confirm this receipt is correct and cannot be edited after submit.</span>
      </label>

      {clientError ? (
        <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-danger">{clientError}</p>
      ) : null}
      {state?.message ? (
        <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-danger">{state.message}</p>
      ) : null}
      {state?.errors?.vehicles?.[0] ? (
        <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-danger">{state.errors.vehicles[0]}</p>
      ) : null}
      {state?.errors?.confirmLocked?.[0] ? (
        <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-danger">{state.errors.confirmLocked[0]}</p>
      ) : null}

      <div className="max-w-xs">
        <button
          type="submit"
          disabled={pending}
          className="btn btn-primary w-full disabled:cursor-not-allowed disabled:opacity-70"
        >
          {pending ? "Saving receipt..." : "Submit receipt"}
        </button>
      </div>
    </form>
  );
}
