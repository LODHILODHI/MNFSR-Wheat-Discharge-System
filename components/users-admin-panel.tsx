"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import {
  CreateAdminForm,
  DeactivateAdminForm,
  ReplaceAdminForm,
} from "@/components/admin-forms";
import { Modal } from "@/components/modal";
import { EmptyState, StatusBadge } from "@/components/ui";

type WarehouseOption = { id: string; name: string; code: string };

type AdminRow = {
  id: string;
  name: string;
  fatherName: string | null;
  cnic: string | null;
  phone: string | null;
  designation: string | null;
  email: string;
  isActive: boolean;
  activeWarehouseId: string | null;
  lastLoginLabel: string;
  warehouse: { id: string; name: string; code: string } | null;
};

export function UsersAdminPanel({
  admins,
  warehouses,
}: {
  admins: AdminRow[];
  warehouses: WarehouseOption[];
}) {
  const [creating, setCreating] = useState(false);
  const [managing, setManaging] = useState<AdminRow | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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
          {admins.length} admin account{admins.length === 1 ? "" : "s"}
        </p>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setNotice(null);
            setCreating(true);
          }}
        >
          Create admin
        </button>
      </div>

      {notice ? (
        <p className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-brand">{notice}</p>
      ) : null}

      <div className="table-wrap overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>Admin</th>
              <th>CNIC / mobile</th>
              <th>Warehouse</th>
              <th>Status</th>
              <th>Last login</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {admins.length === 0 ? (
              <tr>
                <td colSpan={6}>
                  <EmptyState>No admin accounts yet. Create the first admin.</EmptyState>
                </td>
              </tr>
            ) : (
              admins.map((admin) => {
                const active = Boolean(admin.isActive && admin.activeWarehouseId);
                return (
                  <tr key={admin.id}>
                    <td>
                      <p className="font-medium">{admin.name}</p>
                      <p className="text-xs text-muted">
                        {admin.designation ?? "Designation not recorded"} · {admin.email}
                      </p>
                    </td>
                    <td>
                      <p>{admin.cnic ?? "—"}</p>
                      <p className="text-xs text-muted">{admin.phone ?? "—"}</p>
                    </td>
                    <td>
                      {admin.warehouse ? (
                        <Link
                          href={`/warehouses/${admin.warehouse.id}`}
                          className="font-medium text-brand"
                        >
                          {admin.warehouse.name} ({admin.warehouse.code})
                        </Link>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>
                      <StatusBadge tone={active ? "ok" : "muted"}>
                        {active ? "Active" : "Inactive"}
                      </StatusBadge>
                    </td>
                    <td>{admin.lastLoginLabel}</td>
                    <td>
                      {active && admin.activeWarehouseId ? (
                        <button
                          type="button"
                          className="btn btn-secondary h-9 px-3 text-xs"
                          onClick={() => {
                            setNotice(null);
                            setManaging(admin);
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
        title="Create and assign admin"
        description="Each warehouse can have only one active admin. The new admin must change the temporary password on first login."
        onClose={closeCreate}
        size="lg"
      >
        {warehouses.length === 0 ? (
          <p className="rounded-2xl bg-mint/70 px-4 py-3 text-sm text-muted">
            Every warehouse already has an active admin. Replace or deactivate an
            admin before creating another.
          </p>
        ) : (
          <CreateAdminForm warehouses={warehouses} onSuccess={handleSuccess} />
        )}
      </Modal>

      <Modal
        open={Boolean(managing)}
        title={managing ? `Manage ${managing.name}` : "Manage admin"}
        description={
          managing
            ? [
                managing.designation,
                managing.cnic,
                managing.phone,
                managing.warehouse
                  ? `${managing.warehouse.name} (${managing.warehouse.code})`
                  : null,
              ]
                .filter(Boolean)
                .join(" · ") || managing.email
            : undefined
        }
        onClose={closeManage}
        size="lg"
      >
        {managing?.activeWarehouseId ? (
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl bg-[#fff5f5] p-4">
              <h4 className="font-medium">Deactivate admin</h4>
              <p className="mt-1 mb-3 text-sm text-muted">
                The account stays in history and can no longer sign in.
              </p>
              <DeactivateAdminForm userId={managing.id} onSuccess={handleSuccess} />
            </div>
            <div className="rounded-2xl bg-mint/60 p-4">
              <h4 className="font-medium">Replace admin</h4>
              <p className="mt-1 mb-3 text-sm text-muted">
                Create a new admin for this warehouse. The current admin is deactivated.
              </p>
              <ReplaceAdminForm
                warehouseId={managing.activeWarehouseId}
                idPrefix={`replace-${managing.id}`}
                onSuccess={handleSuccess}
              />
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
