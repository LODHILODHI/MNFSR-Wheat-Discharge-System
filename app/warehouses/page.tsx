import Link from "next/link";
import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { CreateWarehouseButton } from "@/components/create-warehouse-button";
import { EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/dal";
import { listWarehousesForUser } from "@/lib/queries";

export const instant = false;

export default async function WarehousesPage(
  props: PageProps<"/warehouses">,
) {
  await io();
  const user = await requireSuperAdmin();
  const searchParams = await props.searchParams;
  const warehouses = await listWarehousesForUser(user);
  const openCreate = searchParams.create === "1";

  return (
    <AppShell user={user} title="Warehouses">
      <PageHeader
        eyebrow="Network"
        title="Warehouses"
        description="Create a warehouse here. Assign its admin later from Users."
        actions={<CreateWarehouseButton defaultOpen={openCreate} />}
      />

      {warehouses.length === 0 ? (
        <div className="card">
          <EmptyState>No warehouses yet. Create the first warehouse to begin.</EmptyState>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {warehouses.map((warehouse) => {
            const admin = warehouse.users[0];
            return (
              <Link
                key={warehouse.id}
                href={`/warehouses/${warehouse.id}`}
                className="card block p-5 transition hover:-translate-y-0.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="section-kicker">{warehouse.code}</p>
                    <h3 className="mt-1 text-lg font-semibold">{warehouse.name}</h3>
                    <p className="mt-1 text-sm text-muted">
                      {warehouse.district}, {warehouse.province}
                    </p>
                  </div>
                  <StatusBadge tone={warehouse.setupCompletedAt ? "ok" : "warn"}>
                    {warehouse.setupCompletedAt ? "Setup done" : "Pending"}
                  </StatusBadge>
                </div>
                <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl bg-[#f8fbf9] px-4 py-3 text-sm">
                  <span className="text-muted">Admin</span>
                  {admin ? (
                    <span className="font-medium">{admin.name}</span>
                  ) : (
                    <StatusBadge tone="warn">Unassigned</StatusBadge>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
