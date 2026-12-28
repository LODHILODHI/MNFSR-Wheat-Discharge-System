"use client";

import { useActionState } from "react";
import { changePasswordAction } from "@/app/actions/auth";
import { SubmitButton } from "@/components/submit-button";

export function ChangePasswordForm() {
  const [state, action] = useActionState(changePasswordAction, undefined);

  return (
    <form action={action} className="space-y-4">
      <Field
        id="currentPassword"
        label="Current password"
        error={state?.errors?.currentPassword?.[0]}
      />
      <Field
        id="newPassword"
        label="New password"
        error={state?.errors?.newPassword?.[0]}
      />
      <Field
        id="confirmPassword"
        label="Confirm new password"
        error={state?.errors?.confirmPassword?.[0]}
      />

      {state?.message ? (
        <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-danger">
          {state.message}
        </p>
      ) : null}

      <p className="text-sm text-muted">
        Use at least 8 characters, with a letter, a number, and a special
        character.
      </p>

      <SubmitButton pendingLabel="Updating password...">
        Update password
      </SubmitButton>
    </form>
  );
}

function Field({
  id,
  label,
  error,
}: {
  id: string;
  label: string;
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
        type="password"
        autoComplete={id === "currentPassword" ? "current-password" : "new-password"}
        required
        className="field"
      />
      {error ? <p className="mt-1 text-sm text-danger">{error}</p> : null}
    </div>
  );
}
