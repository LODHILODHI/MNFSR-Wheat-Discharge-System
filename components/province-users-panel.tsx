"use client";

import { useCallback, useState } from "react";
import { useActionState } from "react";
import { useEffect } from "react";
import {
  createProvinceUserAction,
  deactivateProvinceUserAction,
} from "@/app/actions/province";
import { Modal } from "@/components/modal";
import { SubmitButton } from "@/components/submit-button";
import { EmptyState, StatusBadge } from "@/components/ui";
import { PAKISTAN_PROVINCES } from "@/lib/pakistan";

type ProvinceUserRow = {
  id: string;
  name: string;
  email: string;
  province: string | null;
  activeProvince: string | null;
  isActive: boolean;
  lastLoginLabel: string;
};

export function ProvinceUsersPanel({ users }: { users: ProvinceUserRow[] }) {
  const [creating, setCreating] = useState(false);
  const [managing, setManaging] = useState<ProvinceUserRow | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const taken = new Set(
    users.filter((user) => user.isActive && user.activeProvince).map((user) => user.activeProvince),
  );
  const available = PAKISTAN_PROVINCES.filter((province) => !taken.has(province));

  const closeCreate = useCallback(() => setCreating(false), []);
  const closeManage = useCallback(() => setManaging(null), []);
  const handleSuccess = useCallback((message: string) => {
    setNotice(message);
    setCreating(false);
    setManaging(null);
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {users.length} province account{users.length === 1 ? "" : "s"}
        </p>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setNotice(null);
            setCreating(true);
          }}
        >
          Create province user
        </button>
      </div>

      {notice ? (
        <p className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-brand">{notice}</p>
      ) : null}

      <div className="table-wrap overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>User</th>
              <th>Province</th>
              <th>Status</th>
              <th>Last login</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.length === 0 ? (
              <tr>
                <td colSpan={5}>
                  <EmptyState>No province accounts yet. Create one for each receiving province.</EmptyState>
                </td>
              </tr>
            ) : (
              users.map((user) => {
                const active = Boolean(user.isActive && user.activeProvince);
                return (
                  <tr key={user.id}>
                    <td>
                      <p className="font-medium">{user.name}</p>
                      <p className="text-xs text-muted">{user.email}</p>
                    </td>
                    <td>{user.province ?? "—"}</td>
                    <td>
                      <StatusBadge tone={active ? "ok" : "muted"}>
                        {active ? "Active" : "Inactive"}
                      </StatusBadge>
                    </td>
                    <td>{user.lastLoginLabel}</td>
                    <td>
                      {active ? (
                        <button
                          type="button"
                          className="btn btn-secondary h-9 px-3 text-xs"
                          onClick={() => {
                            setNotice(null);
                            setManaging(user);
                          }}
                        >
                          Manage
                        </button>
                      ) : (
                        <span className="text-muted">History only</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <Modal
        open={creating}
        title="Create province user"
        description="Each province can have one active user. That user sees only Stock Out records sent to this province."
        onClose={closeCreate}
      >
        {available.length === 0 ? (
          <p className="rounded-2xl bg-mint/70 px-4 py-3 text-sm text-muted">
            Every province already has an active user. Deactivate a user before creating another.
          </p>
        ) : (
          <CreateProvinceUserForm provinces={[...available]} onSuccess={handleSuccess} />
        )}
      </Modal>

      <Modal
        open={Boolean(managing)}
        title={managing ? `Manage ${managing.name}` : "Manage province user"}
        description={managing ? `${managing.province ?? "Province"} · ${managing.email}` : undefined}
        onClose={closeManage}
      >
        {managing ? (
          <DeactivateProvinceUserForm userId={managing.id} onSuccess={handleSuccess} />
        ) : null}
      </Modal>
    </div>
  );
}

function CreateProvinceUserForm({
  provinces,
  onSuccess,
}: {
  provinces: string[];
  onSuccess: (message: string) => void;
}) {
  const [state, action] = useActionState(createProvinceUserAction, undefined);

  useEffect(() => {
    if (state?.success) onSuccess(state.success);
  }, [onSuccess, state?.success]);

  return (
    <form action={action} className="grid gap-4">
      <Field id="province-name" label="Name" name="name" error={state?.errors?.name?.[0]} />
      <Field id="province-email" label="Email" name="email" type="email" error={state?.errors?.email?.[0]} />
      <Field
        id="province-password"
        label="Temporary password"
        name="password"
        type="password"
        error={state?.errors?.password?.[0]}
      />
      <div>
        <label htmlFor="province-select" className="mb-1 block text-sm font-medium">
          Province
        </label>
        <select id="province-select" name="province" className="field" defaultValue="" required>
          <option value="" disabled>
            Select province
          </option>
          {provinces.map((province) => (
            <option key={province} value={province}>
              {province}
            </option>
          ))}
        </select>
        {state?.errors?.province?.[0] ? (
          <p className="mt-1 text-sm text-danger">{state.errors.province[0]}</p>
        ) : null}
      </div>
      {state?.message ? (
        <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-danger">{state.message}</p>
      ) : null}
      <SubmitButton pendingLabel="Creating province user...">Create province user</SubmitButton>
    </form>
  );
}

function DeactivateProvinceUserForm({
  userId,
  onSuccess,
}: {
  userId: string;
  onSuccess: (message: string) => void;
}) {
  const [state, action] = useActionState(deactivateProvinceUserAction, undefined);

  useEffect(() => {
    if (state?.success) onSuccess(state.success);
  }, [onSuccess, state?.success]);

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="userId" value={userId} />
      <div>
        <label htmlFor={`deactivate-province-${userId}`} className="mb-1 block text-sm font-medium">
          Reason
        </label>
        <input
          id={`deactivate-province-${userId}`}
          name="reason"
          className="field"
          required
        />
        {state?.errors?.reason?.[0] ? (
          <p className="mt-1 text-sm text-danger">{state.errors.reason[0]}</p>
        ) : null}
      </div>
      {state?.message ? (
        <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-danger">{state.message}</p>
      ) : null}
      <SubmitButton pendingLabel="Deactivating...">Deactivate province user</SubmitButton>
    </form>
  );
}

function Field({
  id,
  label,
  name,
  type = "text",
  error,
}: {
  id: string;
  label: string;
  name: string;
  type?: string;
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
        required
        autoComplete={type === "password" ? "new-password" : "off"}
        className="field"
      />
      {error ? <p className="mt-1 text-sm text-danger">{error}</p> : null}
    </div>
  );
}
