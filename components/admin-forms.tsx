"use client";

import { useEffect } from "react";
import { useActionState } from "react";
import {
  createAdminAction,
  deactivateAdminAction,
  replaceAdminAction,
} from "@/app/actions/admins";
import { SubmitButton } from "@/components/submit-button";

type WarehouseOption = { id: string; name: string; code: string };

export function CreateAdminForm({
  warehouses,
  onSuccess,
}: {
  warehouses: WarehouseOption[];
  onSuccess?: (message: string) => void;
}) {
  const [state, action] = useActionState(createAdminAction, undefined);

  useEffect(() => {
    if (state?.success) {
      onSuccess?.(state.success);
    }
  }, [onSuccess, state?.success]);

  return (
    <form action={action} className="grid gap-4 md:grid-cols-2">
      <AdminFields idPrefix="create-admin" warehouses={warehouses} state={state} />
      <FormMessages state={state} />
      <div className="md:col-span-2 max-w-xs">
        <SubmitButton pendingLabel="Creating admin...">Create and assign admin</SubmitButton>
      </div>
    </form>
  );
}

export function ReplaceAdminForm({
  warehouseId,
  idPrefix,
  onSuccess,
}: {
  warehouseId: string;
  idPrefix: string;
  onSuccess?: (message: string) => void;
}) {
  const [state, action] = useActionState(replaceAdminAction, undefined);

  useEffect(() => {
    if (state?.success) {
      onSuccess?.(state.success);
    }
  }, [onSuccess, state?.success]);

  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="warehouseId" value={warehouseId} />
      <AdminFields idPrefix={idPrefix} state={state} />
      <FormMessages state={state} />
      <SubmitButton pendingLabel="Replacing admin...">Replace admin</SubmitButton>
    </form>
  );
}

export function DeactivateAdminForm({
  userId,
  onSuccess,
}: {
  userId: string;
  onSuccess?: (message: string) => void;
}) {
  const [state, action] = useActionState(deactivateAdminAction, undefined);

  useEffect(() => {
    if (state?.success) {
      onSuccess?.(state.success);
    }
  }, [onSuccess, state?.success]);

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="userId" value={userId} />
      <div>
        <label htmlFor={`reason-${userId}`} className="mb-1 block text-sm font-medium">
          Deactivation reason
        </label>
        <input id={`reason-${userId}`} name="reason" required className="field" />
        {state?.errors?.reason ? (
          <p className="mt-1 text-sm text-danger">{state.errors.reason[0]}</p>
        ) : null}
      </div>
      <FormMessages state={state} />
      <SubmitButton
        pendingLabel="Deactivating..."
        className="btn btn-danger w-full disabled:opacity-70"
      >
        Deactivate admin
      </SubmitButton>
    </form>
  );
}

function AdminFields({
  idPrefix,
  warehouses,
  state,
}: {
  idPrefix: string;
  warehouses?: WarehouseOption[];
  state:
    | {
        errors?: Record<string, string[] | undefined>;
      }
    | undefined;
}) {
  return (
    <>
      <Field id={`${idPrefix}-name`} label="Full name" name="name" error={state?.errors?.name?.[0]} />
      <Field
        id={`${idPrefix}-father`}
        label="Father name"
        name="fatherName"
        error={state?.errors?.fatherName?.[0]}
      />
      <Field
        id={`${idPrefix}-cnic`}
        label="CNIC"
        name="cnic"
        placeholder="00000-0000000-0"
        error={state?.errors?.cnic?.[0]}
      />
      <Field
        id={`${idPrefix}-phone`}
        label="Mobile number"
        name="phone"
        placeholder="03001234567"
        error={state?.errors?.phone?.[0]}
      />
      <Field
        id={`${idPrefix}-designation`}
        label="Designation"
        name="designation"
        placeholder="Warehouse Incharge"
        error={state?.errors?.designation?.[0]}
      />
      <Field id={`${idPrefix}-email`} label="Email" name="email" type="email" error={state?.errors?.email?.[0]} />
      <Field
        id={`${idPrefix}-password`}
        label="Temporary password"
        name="password"
        type="password"
        error={state?.errors?.password?.[0]}
      />
      {warehouses ? (
        <div>
          <label htmlFor={`${idPrefix}-warehouse`} className="mb-1 block text-sm font-medium">
            Assign warehouse
          </label>
          <select
            id={`${idPrefix}-warehouse`}
            name="warehouseId"
            defaultValue=""
            required
            className="field"
          >
            <option value="" disabled>
              Select warehouse
            </option>
            {warehouses.map((warehouse) => (
              <option key={warehouse.id} value={warehouse.id}>
                {warehouse.name} ({warehouse.code})
              </option>
            ))}
          </select>
          {state?.errors?.warehouseId ? (
            <p className="mt-1 text-sm text-danger">{state.errors.warehouseId[0]}</p>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

function Field({
  id,
  label,
  name,
  type = "text",
  placeholder,
  error,
}: {
  id: string;
  label: string;
  name: string;
  type?: string;
  placeholder?: string;
  error?: string;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        name={name}
        type={type}
        placeholder={placeholder}
        required
        autoComplete={type === "password" ? "new-password" : "off"}
        className="field"
      />
      {error ? <p className="mt-1 text-sm text-danger">{error}</p> : null}
    </div>
  );
}

function FormMessages({
  state,
}: {
  state?: { message?: string; success?: string };
}) {
  return (
    <>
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
    </>
  );
}
