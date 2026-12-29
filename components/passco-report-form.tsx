"use client";

import { useActionState } from "react";
import {
  createPasscoReportAction,
  updatePasscoReportAction,
} from "@/app/actions/passco";
import { SubmitButton } from "@/components/submit-button";
import { PASSCO_SOURCE } from "@/lib/passco-calc";

export function PasscoReportForm({
  report,
}: {
  report?: {
    id: string;
    source: string;
    stockDate: string;
    openingCarriedFrom: string;
  };
}) {
  const action = report?.id
    ? updatePasscoReportAction.bind(null, report.id)
    : createPasscoReportAction;
  const [state, formAction] = useActionState(action, undefined);

  return (
    <form action={formAction} className="grid gap-4 md:grid-cols-2">
      <div className="md:col-span-2">
        <label htmlFor="passco-source" className="mb-1 block text-sm font-medium">
          Source
        </label>
        <input
          id="passco-source"
          className="field"
          name="source"
          defaultValue={report?.source ?? PASSCO_SOURCE}
        />
        {state?.errors?.source?.[0] ? (
          <p className="mt-1 text-xs text-danger">{state.errors.source[0]}</p>
        ) : null}
      </div>
      <div>
        <label htmlFor="passco-stock-date" className="mb-1 block text-sm font-medium">
          Stock date
        </label>
        <input
          id="passco-stock-date"
          className="field"
          type="date"
          name="stockDate"
          defaultValue={report?.stockDate}
          required
        />
        {state?.errors?.stockDate?.[0] ? (
          <p className="mt-1 text-xs text-danger">{state.errors.stockDate[0]}</p>
        ) : null}
      </div>
      <div>
        <label htmlFor="passco-opening-from" className="mb-1 block text-sm font-medium">
          Opening carried from
        </label>
        <input
          id="passco-opening-from"
          className="field"
          type="date"
          name="openingCarriedFrom"
          defaultValue={report?.openingCarriedFrom}
          required
        />
        {state?.errors?.openingCarriedFrom?.[0] ? (
          <p className="mt-1 text-xs text-danger">{state.errors.openingCarriedFrom[0]}</p>
        ) : null}
      </div>
      {state?.message ? <p className="text-sm text-danger md:col-span-2">{state.message}</p> : null}
      <div className="md:col-span-2">
        <SubmitButton pendingLabel="Saving report...">
          {report?.id ? "Save report details" : "Create PASSCO report"}
        </SubmitButton>
      </div>
    </form>
  );
}
