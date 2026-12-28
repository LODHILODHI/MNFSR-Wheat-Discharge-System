"use client";

import { useFormStatus } from "react-dom";

export function SubmitButton({
  children,
  pendingLabel,
  className,
}: {
  children: React.ReactNode;
  pendingLabel: string;
  className?: string;
}) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className={
        className ??
        "btn btn-primary w-full disabled:cursor-not-allowed disabled:opacity-70"
      }
    >
      {pending ? pendingLabel : children}
    </button>
  );
}
