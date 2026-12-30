import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { WarehouseStockLogTable } from "@/components/warehouse-stock-log-table";
import { PageHeader } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/dal";
import { listWarehouseStockLogs } from "@/lib/queries";

export const instant = false;

export default async function WarehouseStockLogPage() {
  await io();
  const user = await requireSuperAdmin();
  const logs = await listWarehouseStockLogs();

  return (
    <AppShell user={user} title="Stock change log" wide>
      <PageHeader
        eyebrow="Super Admin"
        title="Stock change log"
        description="Each warehouse stock edit is recorded with the warehouse, time, changed figures, and who saved it."
      />
      <WarehouseStockLogTable logs={logs} />
    </AppShell>
  );
}
