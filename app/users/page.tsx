import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { UsersAdminPanel } from "@/components/users-admin-panel";
import { PageHeader } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/dal";
import { passcoZoneName } from "@/lib/passco-calc";
import { listAdminAccounts, listWarehousesForUser } from "@/lib/queries";
import { formatKarachiDateTime } from "@/lib/datetime";

export const instant = false;

export default async function UsersPage() {
  await io();
  const user = await requireSuperAdmin();
  const [admins, warehouses] = await Promise.all([
    listAdminAccounts(),
    listWarehousesForUser(user),
  ]);

  const unassignedWarehouses = warehouses
    .filter((warehouse) => warehouse.users.length === 0)
    .map((warehouse) => ({
      id: warehouse.id,
      name: passcoZoneName(warehouse),
      code: warehouse.code,
    }));

  return (
    <AppShell user={user} title="Users">
      <PageHeader
        eyebrow="Access"
        title="Admin accounts"
        description="Admins are listed here. Create and manage accounts in a dialog so the list stays in place."
      />
      <UsersAdminPanel
        warehouses={unassignedWarehouses}
        admins={admins.map((admin) => ({
          id: admin.id,
          name: admin.name,
          fatherName: admin.fatherName,
          cnic: admin.cnic,
          phone: admin.phone,
          designation: admin.designation,
          email: admin.email,
          isActive: admin.isActive,
          activeWarehouseId: admin.activeWarehouseId,
          lastLoginLabel: admin.lastLoginAt
            ? formatKarachiDateTime(admin.lastLoginAt)
            : "Never",
          warehouse: admin.warehouse,
        }))}
      />
    </AppShell>
  );
}
