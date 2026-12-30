"use client";

import {
  formatEnteredQuantity,
  resolveQuantityEntry,
  type QuantityEntryState,
  type QuantityUnit,
} from "@/lib/quantity-entry";

export function QuantityEntryFields({
  idPrefix,
  label,
  value,
  onChange,
  error,
  allowZero = false,
}: {
  idPrefix: string;
  label: string;
  value: QuantityEntryState;
  onChange: (value: QuantityEntryState) => void;
  error?: string;
  allowZero?: boolean;
}) {
  const resolved = resolveQuantityEntry(value, { label, allowZero });

  return (
    <div className="space-y-3">
      <div>
        <label htmlFor={`${idPrefix}-unit`} className="mb-1 block text-sm font-medium">
          {label} unit
        </label>
        <select
          id={`${idPrefix}-unit`}
          className="field"
          value={value.unit}
          onChange={(event) =>
            onChange({
              unit: event.target.value as QuantityUnit,
              quantity: "",
              bagWeightKg: "",
              bags: "",
            })
          }
        >
          <option value="KG">Kilograms (kg)</option>
          <option value="MT">Metric tons (MT)</option>
          <option value="BAGS">Bags</option>
        </select>
      </div>

      {value.unit === "BAGS" ? (
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label htmlFor={`${idPrefix}-bagWeightKg`} className="mb-1 block text-sm font-medium">
              Bag weight (kg)
            </label>
            <input
              id={`${idPrefix}-bagWeightKg`}
              className="field"
              value={value.bagWeightKg}
              aria-invalid={Boolean(error)}
              onChange={(event) => onChange({ ...value, bagWeightKg: event.target.value })}
            />
          </div>
          <div>
            <label htmlFor={`${idPrefix}-bags`} className="mb-1 block text-sm font-medium">
              Number of bags
            </label>
            <input
              id={`${idPrefix}-bags`}
              className="field"
              value={value.bags}
              aria-invalid={Boolean(error)}
              onChange={(event) => onChange({ ...value, bags: event.target.value })}
            />
          </div>
        </div>
      ) : (
        <div>
          <label htmlFor={`${idPrefix}-quantity`} className="mb-1 block text-sm font-medium">
            {label} ({value.unit === "MT" ? "MT" : "kg"})
          </label>
          <input
            id={`${idPrefix}-quantity`}
            className="field"
            value={value.quantity}
            aria-invalid={Boolean(error)}
            onChange={(event) => onChange({ ...value, quantity: event.target.value })}
          />
        </div>
      )}

      {resolved.ok ? (
        <p className="text-sm text-muted">Equals {formatEnteredQuantity(resolved)}</p>
      ) : null}
      {error ? <p className="text-sm text-danger">{error}</p> : null}
    </div>
  );
}
