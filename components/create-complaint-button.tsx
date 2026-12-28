"use client";

import { useCallback, useState } from "react";
import { CreateComplaintForm } from "@/components/complaint-forms";
import { Modal } from "@/components/modal";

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

export function CreateComplaintButton({
  dispatches,
  recoveries,
  warehouses,
  defaultOpen = false,
}: {
  dispatches: DispatchTarget[];
  recoveries: RecoveryTarget[];
  warehouses: WarehouseTarget[];
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const close = useCallback(() => setOpen(false), []);

  return (
    <>
      <button type="button" className="btn btn-primary" onClick={() => setOpen(true)}>
        New complaint
      </button>
      <Modal
        open={open}
        title="Raise a complaint"
        description="Describe the mistake and the correct values. Super Admin will review it."
        onClose={close}
      >
        <CreateComplaintForm
          dispatches={dispatches}
          recoveries={recoveries}
          warehouses={warehouses}
        />
      </Modal>
    </>
  );
}
