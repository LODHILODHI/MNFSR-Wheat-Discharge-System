"use client";

import { useMemo, useState } from "react";
import { useActionState } from "react";
import { updateWarehouseStockAction } from "@/app/actions/warehouse-stock";
import { SubmitButton } from "@/components/submit-button";
import {
  PASSCO_INPUT_FIELDS,
  calculatePasscoFigures,
  emptyPasscoInput,
  normalizePasscoMt,
  roundPasscoMt,
  type PasscoInputFigures,
} from "@/lib/passco-calc";

const FIELD_GROUPS: Array<{
  title: string;
  local: keyof PasscoInputFigures;
  imported: keyof PasscoInputFigures;
}> = [
  { title: "Opening", local: "openingLocal", imported: "openingImported" },
  { title: "Shortage / theft", local: "shortageTheftLocal", imported: "shortageTheftImported" },
  { title: "Damaged PCSIR unfit", local: "damagedPcsirUnfitLocal", imported: "damagedPcsirUnfitImported" },
  { title: "Damaged flood", local: "damagedFloodLocal", imported: "damagedFloodImported" },
  { title: "Deteriorated", local: "deterioratedLocal", imported: "deterioratedImported" },
  { title: "Dispatch", local: "dispatchLocal", imported: "dispatchImported" },
];

function totalOf(local: string, imported: string) {
  const left = normalizePasscoMt(local) ?? "0.000";
  const right = normalizePasscoMt(imported) ?? "0.000";
  return calculatePasscoFigures({
    ...emptyPasscoInput(),
    openingLocal: left,
    openingImported: right,
  }).openingTotal;
}

export function WarehouseStockEditForm({
  warehouseId,
  localMt,
  importedMt,
  initialValues,
}: {
  warehouseId: string;
  localMt: string;
  importedMt: string;
  initialValues: PasscoInputFigures;
}) {
  const action = updateWarehouseStockAction.bind(null, warehouseId);
  const [state, formAction] = useActionState(action, undefined);
  const [local, setLocal] = useState(roundPasscoMt(localMt) ?? localMt);
  const [imported, setImported] = useState(roundPasscoMt(importedMt) ?? importedMt);
  const [values, setValues] = useState<PasscoInputFigures>(() => {
    const next = { ...emptyPasscoInput(), ...initialValues };
    for (const field of PASSCO_INPUT_FIELDS) {
      next[field] = roundPasscoMt(next[field], field.startsWith("shortageTheft")) ?? next[field];
    }
    return next;
  });

  const preview = useMemo(() => {
    const normalized = { ...emptyPasscoInput() };
    for (const field of PASSCO_INPUT_FIELDS) {
      const allowNegative = field.startsWith("shortageTheft");
      normalized[field] = normalizePasscoMt(values[field], allowNegative) ?? "0.000";
    }
    return calculatePasscoFigures(normalized);
  }, [values]);

  const closingLocal = normalizePasscoMt(local) ?? "0.000";
  const closingImported = normalizePasscoMt(imported) ?? "0.000";
  const closingTotal = totalOf(closingLocal, closingImported);

  return (
    <form action={formAction} className="space-y-5">
      <div className="grid gap-4 md:grid-cols-3">
        <MtField
          id="localMt"
          label="Local MT"
          value={local}
          error={state?.errors?.localMt?.[0]}
          onChange={setLocal}
          onBlur={() => setLocal((current) => roundPasscoMt(current) ?? current)}
        />
        <MtField
          id="importedMt"
          label="Imported MT"
          value={imported}
          error={state?.errors?.importedMt?.[0]}
          onChange={setImported}
          onBlur={() => setImported((current) => roundPasscoMt(current) ?? current)}
        />
        <div className="rounded-2xl bg-mint/70 px-4 py-3">
          <p className="text-xs font-medium tracking-wide text-muted uppercase">Closing MT</p>
          <p className="mt-2 text-xl font-semibold">{closingTotal}</p>
        </div>
      </div>

      <div className="table-wrap overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>Head</th>
              <th>Local MT</th>
              <th>Imported MT</th>
              <th>Total MT</th>
            </tr>
          </thead>
          <tbody>
            {FIELD_GROUPS.map((group) => (
              <tr key={group.title}>
                <td className="font-medium">{group.title}</td>
                <td>
                  <input
                    className="field"
                    name={group.local}
                    value={values[group.local]}
                    onChange={(event) =>
                      setValues((current) => ({ ...current, [group.local]: event.target.value }))
                    }
                    onBlur={() =>
                      setValues((current) => ({
                        ...current,
                        [group.local]:
                          roundPasscoMt(current[group.local], group.local.startsWith("shortageTheft")) ??
                          current[group.local],
                      }))
                    }
                  />
                  {state?.errors?.[group.local]?.[0] ? (
                    <p className="mt-1 text-xs text-danger">{state.errors[group.local]?.[0]}</p>
                  ) : null}
                </td>
                <td>
                  <input
                    className="field"
                    name={group.imported}
                    value={values[group.imported]}
                    onChange={(event) =>
                      setValues((current) => ({ ...current, [group.imported]: event.target.value }))
                    }
                    onBlur={() =>
                      setValues((current) => ({
                        ...current,
                        [group.imported]:
                          roundPasscoMt(
                            current[group.imported],
                            group.imported.startsWith("shortageTheft"),
                          ) ?? current[group.imported],
                      }))
                    }
                  />
                  {state?.errors?.[group.imported]?.[0] ? (
                    <p className="mt-1 text-xs text-danger">{state.errors[group.imported]?.[0]}</p>
                  ) : null}
                </td>
                <td className="font-semibold">
                  {group.local === "openingLocal"
                    ? preview.openingTotal
                    : group.local === "shortageTheftLocal"
                      ? preview.shortageTheftTotal
                      : group.local === "damagedPcsirUnfitLocal"
                        ? preview.damagedPcsirUnfitTotal
                        : group.local === "damagedFloodLocal"
                          ? preview.damagedFloodTotal
                          : group.local === "deterioratedLocal"
                            ? preview.deterioratedTotal
                            : preview.dispatchTotal}
                </td>
              </tr>
            ))}
            <tr>
              <td className="font-medium">Total losses</td>
              <td>{preview.totalLossesLocal}</td>
              <td>{preview.totalLossesImported}</td>
              <td className="font-semibold">{preview.totalLossesTotal}</td>
            </tr>
            <tr>
              <td className="font-medium">Closing</td>
              <td>{closingLocal}</td>
              <td>{closingImported}</td>
              <td className="font-semibold">{closingTotal}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <p className="text-sm text-muted">
        Totals are Local plus Imported. Total losses are Shortage / theft plus Damaged PCSIR unfit
        plus Damaged flood plus Deteriorated. Opening and Dispatch start from the latest figures.
        Closing stays the live Local and Imported stock. Saving these figures makes them the new baseline.
      </p>

      {state?.message ? <p className="text-sm text-danger">{state.message}</p> : null}

      <SubmitButton pendingLabel="Saving stock figures...">Save stock figures</SubmitButton>
    </form>
  );
}

function MtField({
  id,
  label,
  value,
  error,
  onChange,
  onBlur,
}: {
  id: string;
  label: string;
  value: string;
  error?: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        name={id}
        className="field"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
      />
      {error ? <p className="mt-1 text-xs text-danger">{error}</p> : null}
    </div>
  );
}
