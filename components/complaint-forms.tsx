"use client";

import { useMemo, useState } from "react";
import { useActionState } from "react";
import {
  createComplaintAction,
  rejectComplaintAction,
  replyComplaintAction,
  resolveComplaintAction,
} from "@/app/actions/complaints";
import { SubmitButton } from "@/components/submit-button";

type DispatchTarget = {
  id: string;
  challanNumber: string;
  warehouse: { code: string; name: string };
};

type RecoveryTarget = {
  id: string;
  recoveryNumber: string;
  warehouse: { code: string; name: string };
};

type WarehouseTarget = { id: string; name: string; code: string };

export function CreateComplaintForm({
  dispatches,
  recoveries,
  warehouses,
}: {
  dispatches: DispatchTarget[];
  recoveries: RecoveryTarget[];
  warehouses: WarehouseTarget[];
}) {
  const [state, action] = useActionState(createComplaintAction, undefined);
  const [targetType, setTargetType] = useState<"DISPATCH" | "RECOVERY" | "WAREHOUSE_SETUP">(
    "DISPATCH",
  );

  const options = useMemo(() => {
    if (targetType === "WAREHOUSE_SETUP") {
      return warehouses.map((warehouse) => ({
        id: warehouse.id,
        label: `${warehouse.name} (${warehouse.code}) setup`,
      }));
    }
    if (targetType === "RECOVERY") {
      return recoveries.map((recovery) => ({
        id: recovery.id,
        label: `${recovery.recoveryNumber} · ${recovery.warehouse.code}`,
      }));
    }
    return dispatches.map((dispatch) => ({
      id: dispatch.id,
      label: `${dispatch.challanNumber} · ${dispatch.warehouse.code}`,
    }));
  }, [dispatches, recoveries, targetType, warehouses]);

  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="targetType" className="mb-1 block text-sm font-medium">
          Complaint about
        </label>
        <select
          id="targetType"
          name="targetType"
          className="field"
          value={targetType}
          onChange={(event) =>
            setTargetType(event.target.value as "DISPATCH" | "RECOVERY" | "WAREHOUSE_SETUP")
          }
        >
          <option value="DISPATCH">Stock Out</option>
          <option value="RECOVERY">Recovery</option>
          <option value="WAREHOUSE_SETUP">Warehouse setup</option>
        </select>
      </div>
      <div>
        <label htmlFor="targetId" className="mb-1 block text-sm font-medium">
          Record
        </label>
        <select id="targetId" name="targetId" className="field" required defaultValue="">
          <option value="" disabled>
            Select record
          </option>
          {options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
        {state?.errors?.targetId ? (
          <p className="mt-1 text-sm text-danger">{state.errors.targetId[0]}</p>
        ) : null}
      </div>
      <div>
        <label htmlFor="description" className="mb-1 block text-sm font-medium">
          What is wrong
        </label>
        <textarea id="description" name="description" className="field" required />
        {state?.errors?.description ? (
          <p className="mt-1 text-sm text-danger">{state.errors.description[0]}</p>
        ) : null}
      </div>
      <div>
        <label htmlFor="correctValues" className="mb-1 block text-sm font-medium">
          Correct values
        </label>
        <textarea id="correctValues" name="correctValues" className="field" required />
        {state?.errors?.correctValues ? (
          <p className="mt-1 text-sm text-danger">{state.errors.correctValues[0]}</p>
        ) : null}
      </div>
      <div>
        <label htmlFor="attachment" className="mb-1 block text-sm font-medium">
          Attachment
        </label>
        <input
          id="attachment"
          name="attachment"
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
          className="block w-full rounded-2xl border border-dashed border-line bg-[#f7fbf8] px-4 py-3 text-sm"
        />
      </div>
      {state?.message ? (
        <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-danger">{state.message}</p>
      ) : null}
      <div className="max-w-xs">
        <SubmitButton pendingLabel="Sending complaint...">Submit complaint</SubmitButton>
      </div>
    </form>
  );
}

export function ComplaintReplyForm({ complaintId }: { complaintId: string }) {
  const [state, action] = useActionState(replyComplaintAction, undefined);

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="complaintId" value={complaintId} />
      <textarea name="message" className="field" required placeholder="Write a reply" />
      {state?.errors?.message ? (
        <p className="text-sm text-danger">{state.errors.message[0]}</p>
      ) : null}
      {state?.message ? <p className="text-sm text-danger">{state.message}</p> : null}
      {state?.success ? <p className="text-sm text-brand">{state.success}</p> : null}
      <div className="max-w-xs">
        <SubmitButton pendingLabel="Sending reply...">Send reply</SubmitButton>
      </div>
    </form>
  );
}

export function ComplaintReviewForms({ complaintId }: { complaintId: string }) {
  const [resolveState, resolveAction] = useActionState(resolveComplaintAction, undefined);
  const [rejectState, rejectAction] = useActionState(rejectComplaintAction, undefined);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <form action={resolveAction} className="space-y-3 rounded-2xl bg-mint/60 p-4">
        <input type="hidden" name="complaintId" value={complaintId} />
        <h4 className="font-medium">Resolve</h4>
        <textarea name="resolutionNote" className="field" required placeholder="Resolution note" />
        {resolveState?.errors?.resolutionNote ? (
          <p className="text-sm text-danger">{resolveState.errors.resolutionNote[0]}</p>
        ) : null}
        {resolveState?.message ? (
          <p className="text-sm text-danger">{resolveState.message}</p>
        ) : null}
        {resolveState?.success ? (
          <p className="text-sm text-brand">{resolveState.success}</p>
        ) : null}
        <SubmitButton pendingLabel="Resolving...">Resolve complaint</SubmitButton>
      </form>
      <form action={rejectAction} className="space-y-3 rounded-2xl bg-[#fff5f5] p-4">
        <input type="hidden" name="complaintId" value={complaintId} />
        <h4 className="font-medium">Reject</h4>
        <textarea name="rejectReason" className="field" required placeholder="Reject reason" />
        {rejectState?.errors?.rejectReason ? (
          <p className="text-sm text-danger">{rejectState.errors.rejectReason[0]}</p>
        ) : null}
        {rejectState?.message ? (
          <p className="text-sm text-danger">{rejectState.message}</p>
        ) : null}
        {rejectState?.success ? (
          <p className="text-sm text-brand">{rejectState.success}</p>
        ) : null}
        <SubmitButton
          pendingLabel="Rejecting..."
          className="btn btn-danger w-full disabled:opacity-70"
        >
          Reject complaint
        </SubmitButton>
      </form>
    </div>
  );
}
