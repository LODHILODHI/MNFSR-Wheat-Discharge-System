"use client";

import { ProvinceUsersPanel } from "@/components/province-users-panel";
import { Tabs } from "@/components/tabs";
import { UsersAdminPanel } from "@/components/users-admin-panel";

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

type ProvinceUserRow = {
  id: string;
  name: string;
  email: string;
  province: string | null;
  activeProvince: string | null;
  isActive: boolean;
  lastLoginLabel: string;
};

export function UsersTabs({
  admins,
  warehouses,
  provinceUsers,
}: {
  admins: AdminRow[];
  warehouses: WarehouseOption[];
  provinceUsers: ProvinceUserRow[];
}) {
  return (
    <Tabs
      defaultTab="admins"
      tabs={[
        {
          id: "admins",
          label: "Admins",
          hint: "Warehouse admin accounts. Each warehouse can have one active admin.",
          content: <UsersAdminPanel admins={admins} warehouses={warehouses} />,
        },
        {
          id: "province",
          label: "Province",
          hint: "Province users receive Stock Out for one province and record how much arrived.",
          content: <ProvinceUsersPanel users={provinceUsers} />,
        },
      ]}
    />
  );
}
