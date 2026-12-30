"use client";

import { useActionState } from "react";
import { createWarehouseAction, updateWarehouseAction } from "@/app/actions/warehouses";
import { SubmitButton } from "@/components/submit-button";
import { PAKISTAN_PROVINCES } from "@/lib/pakistan";

type WarehouseValues = {
  id?: string;
  name: string;
  code: string;
  province: string;
  district: string;
  address: string;
};

export function WarehouseForm({ warehouse }: { warehouse?: WarehouseValues }) {
  const action = warehouse?.id
    ? updateWarehouseAction.bind(null, warehouse.id)
    : createWarehouseAction;
  const [state, formAction] = useActionState(action, undefined);

  return (
    <form action={formAction} className="grid gap-4 md:grid-cols-2">
      <Field id="warehouse-name" label="Warehouse name" name="name" defaultValue={warehouse?.name} error={state?.errors?.name?.[0]} />
      <Field
        id="warehouse-code"
        label="Warehouse code"
        name="code"
        defaultValue={warehouse?.code}
        error={state?.errors?.code?.[0]}
        disabled={Boolean(warehouse?.id)}
      />
      <div>
        <label htmlFor="warehouse-province" className="mb-1 block text-sm font-medium">
          Province
        </label>
        <select
          id="warehouse-province"
          name="province"
          defaultValue={warehouse?.province ?? ""}
          required
          className="field"
        >
          <option value="" disabled>
            Select province
          </option>
          {PAKISTAN_PROVINCES.map((province) => (
            <option key={province} value={province}>
              {province}
            </option>
          ))}
        </select>
        {state?.errors?.province ? (
          <p className="mt-1 text-sm text-danger">{state.errors.province[0]}</p>
        ) : null}
      </div>
      <Field id="warehouse-district" label="District" name="district" defaultValue={warehouse?.district} error={state?.errors?.district?.[0]} />
      {warehouse?.id ? (
        <input type="hidden" name="address" value={warehouse.address} />
      ) : (
        <div className="md:col-span-2">
          <label htmlFor="warehouse-address" className="mb-1 block text-sm font-medium">
            Address
          </label>
          <textarea
            id="warehouse-address"
            name="address"
            defaultValue={warehouse?.address}
            required
            className="field"
          />
          {state?.errors?.address ? (
            <p className="mt-1 text-sm text-danger">{state.errors.address[0]}</p>
          ) : null}
        </div>
      )}

      {state?.message ? (
        <p className="md:col-span-2 rounded-xl bg-red-50 px-3 py-2 text-sm text-danger">
          {state.message}
        </p>
      ) : null}
      {state?.success ? (
        <p className="md:col-span-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-brand">
          {state.success}
        </p>
      ) : null}

      <div className="md:col-span-2 max-w-xs">
        <SubmitButton pendingLabel={warehouse ? "Saving..." : "Creating..."}>
          {warehouse ? "Save warehouse" : "Create warehouse"}
        </SubmitButton>
      </div>
    </form>
  );
}

function Field({
  id,
  label,
  name,
  defaultValue,
  error,
  disabled,
}: {
  id: string;
  label: string;
  name: string;
  defaultValue?: string;
  error?: string;
  disabled?: boolean;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        name={name}
        defaultValue={defaultValue}
        required={!disabled}
        disabled={disabled}
        className="field disabled:opacity-70"
      />
      {disabled ? <input type="hidden" name={name} value={defaultValue} /> : null}
      {error ? <p className="mt-1 text-sm text-danger">{error}</p> : null}
    </div>
  );
}
