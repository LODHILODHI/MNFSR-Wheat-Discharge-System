"use client";

import { useActionState, useState } from "react";
import { deleteDispatchAction } from "@/app/actions/dispatch";
import { deleteRecoveryAction } from "@/app/actions/recovery";

export function RecordDeleteForm({
  kind,
  recordId,
}: {
  kind: "dispatch" | "recovery";
  recordId: string;
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(
    kind === "dispatch" ? deleteDispatchAction : deleteRecoveryAction,
    undefined,
  );

  if (!open) {
    return (
      <button type="button" className="btn btn-secondary" onClick={() => setOpen(true)}>
        Delete
      </button>
    );
  }

  return (
    <form action={formAction} className="w-full max-w-sm space-y-3 rounded-2xl border border-line p-4">
      <input type="hidden" name={kind === "dispatch" ? "dispatchId" : "recoveryId"} value={recordId} />
      <p className="text-sm">
        Delete this {kind === "dispatch" ? "Stock Out" : "recovery"}? Warehouse stock will be reversed.
      </p>
      <label className="block text-sm">
        Reason
        <input name="reason" className="field mt-1" placeholder="Optional" />
      </label>
      {state?.message ? <p className="text-sm text-danger">{state.message}</p> : null}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? "Deleting..." : "Confirm delete"}
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}
