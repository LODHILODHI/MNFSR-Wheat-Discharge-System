"use client";

import { useMemo, useState } from "react";
import { useActionState } from "react";
import { useRouter } from "next/navigation";
import { savePasscoZoneAction } from "@/app/actions/passco";
import { SubmitButton } from "@/components/submit-button";
import {
  PASSCO_INPUT_FIELDS,
  calculatePasscoFigures,
  emptyPasscoInput,
  normalizePasscoMt,
  type PasscoInputFigures,
} from "@/lib/passco-calc";

const FIELD_GROUPS: Array<{
  title: string;
  local: keyof PasscoInputFigures;
  imported: keyof PasscoInputFigures;
  allowNegative?: boolean;
}> = [
  { title: "Opening", local: "openingLocal", imported: "openingImported" },
  { title: "Shortage / theft", local: "shortageTheftLocal", imported: "shortageTheftImported", allowNegative: true },
  { title: "Damaged PCSIR unfit", local: "damagedPcsirUnfitLocal", imported: "damagedPcsirUnfitImported" },
  { title: "Damaged flood", local: "damagedFloodLocal", imported: "damagedFloodImported" },
  { title: "Deteriorated", local: "deterioratedLocal", imported: "deterioratedImported" },
  { title: "Dispatch", local: "dispatchLocal", imported: "dispatchImported" },
];

export function PasscoZoneForm({
  reportId,
  warehouseId,
  warehouses,
  lockWarehouse,
  initialValues,
}: {
  reportId: string;
  warehouseId: string;
  warehouses: Array<{ id: string; code: string; name: string }>;
  lockWarehouse: boolean;
  initialValues?: Partial<PasscoInputFigures>;
}) {
  const router = useRouter();
  const [state, formAction] = useActionState(savePasscoZoneAction, undefined);
  const [values, setValues] = useState<PasscoInputFigures>({
    ...emptyPasscoInput(),
    ...initialValues,
  });

  const preview = useMemo(() => {
    const normalized = { ...emptyPasscoInput() };
    for (const field of PASSCO_INPUT_FIELDS) {
      const allowNegative = field.startsWith("shortageTheft");
      normalized[field] = normalizePasscoMt(values[field], allowNegative) ?? "0.000";
    }
    return calculatePasscoFigures(normalized);
  }, [values]);

  return (
    <form action={formAction} className="space-y-5">
      <input type="hidden" name="reportId" value={reportId} />
      {lockWarehouse ? <input type="hidden" name="warehouseId" value={warehouseId} /> : null}

      <div>
        <label htmlFor="passco-warehouse" className="mb-1 block text-sm font-medium">
          Warehouse
        </label>
        {lockWarehouse ? (
          <p className="rounded-2xl bg-mint/70 px-4 py-3 font-medium">
            {warehouses[0]?.code} · {warehouses[0]?.name}
          </p>
        ) : (
          <select
            id="passco-warehouse"
            className="field"
            name="warehouseId"
            value={warehouseId}
            required
            onChange={(event) => {
              const nextWarehouseId = event.target.value;
              router.push(
                nextWarehouseId
                  ? `/passco/${reportId}/warehouse?warehouseId=${nextWarehouseId}`
                  : `/passco/${reportId}/warehouse`,
              );
            }}
          >
            <option value="">Select warehouse</option>
            {warehouses.map((warehouse) => (
              <option key={warehouse.id} value={warehouse.id}>
                {warehouse.code} · {warehouse.name}
              </option>
            ))}
          </select>
        )}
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
              <td>{preview.closingLocal}</td>
              <td>{preview.closingImported}</td>
              <td className="font-semibold">{preview.closingTotal}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <p className="text-sm text-muted">
        Total losses = Shortage / theft + Damaged PCSIR unfit + Damaged flood + Deteriorated.
        Closing = Opening − Total losses − Dispatch. Totals update automatically.
      </p>

      {state?.message ? <p className="text-sm text-danger">{state.message}</p> : null}

      <SubmitButton pendingLabel="Saving PASSCO figures...">Save warehouse figures</SubmitButton>
    </form>
  );
}
