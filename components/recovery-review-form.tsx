"use client";

import { markRecoveryReviewedAction } from "@/app/actions/recovery";
import { SubmitButton } from "@/components/submit-button";

export function RecoveryReviewForm({ recoveryId }: { recoveryId: string }) {
  return (
    <form action={markRecoveryReviewedAction} className="rounded-2xl bg-mint/70 p-4">
      <input type="hidden" name="recoveryId" value={recoveryId} />
      <p className="text-sm">
        This recovery is waiting for Super Admin review. Mark it reviewed after you have checked
        the warehouse, person, bags, and documents.
      </p>
      <div className="mt-3 max-w-xs">
        <SubmitButton pendingLabel="Saving review...">Mark as reviewed</SubmitButton>
      </div>
    </form>
  );
}
