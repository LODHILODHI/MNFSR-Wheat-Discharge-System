"use client";

import { useCallback, useState } from "react";
import { Modal } from "@/components/modal";
import { WarehouseForm } from "@/components/warehouse-form";

export function CreateWarehouseButton({
  defaultOpen = false,
  variant = "primary",
  label = "Create warehouse",
}: {
  defaultOpen?: boolean;
  variant?: "primary" | "light";
  label?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const close = useCallback(() => setOpen(false), []);

  return (
    <>
      <button
        type="button"
        className={`btn ${variant === "light" ? "border border-white/20 bg-white/10 text-white hover:bg-white/16" : "btn-primary"}`}
        onClick={() => setOpen(true)}
      >
        {label}
      </button>
      <Modal
        open={open}
        title="Create warehouse"
        description="Enter the warehouse name, unique code, province, district, and address. Assign an admin later from Users."
        onClose={close}
      >
        <WarehouseForm />
      </Modal>
    </>
  );
}
