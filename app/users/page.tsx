import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { UsersTabs } from "@/components/users-tabs";
import { PageHeader } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/dal";
import { passcoZoneName } from "@/lib/passco-calc";
import { listAdminAccounts, listProvinceAccounts, listWarehousesForUser } from "@/lib/queries";
import { formatKarachiDateTime } from "@/lib/datetime";

export const instant = false;

export default async function UsersPage() {
  await io();
  const user = await requireSuperAdmin();
  const [admins, warehouses, provinceUsers] = await Promise.all([
    listAdminAccounts(),
    listWarehousesForUser(user),
    listProvinceAccounts(),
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
        title="User accounts"
        description="Warehouse admins and province users are listed here. Create and manage accounts in a dialog so the list stays in place."
      />
      <UsersTabs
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
        provinceUsers={provinceUsers.map((account) => ({
          id: account.id,
          name: account.name,
          email: account.email,
          province: account.province,
          activeProvince: account.activeProvince,
          isActive: account.isActive,
          lastLoginLabel: account.lastLoginAt
            ? formatKarachiDateTime(account.lastLoginAt)
            : "Never",
        }))}
      />
    </AppShell>
  );
}
