import Link from "next/link";
import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { ButtonLink, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { requireAppUser } from "@/lib/dal";
import { formatKarachiDate, formatKarachiDateTime } from "@/lib/datetime";
import { formatStoredQuantity } from "@/lib/quantity-entry";
import { passcoZoneName } from "@/lib/passco-calc";
import { countNewRecoveries, listRecoveriesForUser } from "@/lib/queries";

export const instant = false;

export default async function RecoveryListPage() {
  await io();
  const user = await requireAppUser();
  const [recoveries, newCount] = await Promise.all([
    listRecoveriesForUser(user),
    user.role === "SUPER_ADMIN" ? countNewRecoveries() : Promise.resolve(0),
  ]);

  return (
    <AppShell user={user} title="Recovery">
      <PageHeader
        eyebrow="Recovered wheat"
        title="Recovery"
        description={
          user.role === "SUPER_ADMIN"
            ? "New recoveries from warehouse admins appear first until you review them."
            : "Record wheat recovered into your warehouse. Super Admin reviews each new recovery."
        }
        actions={<ButtonLink href="/recovery/new">New recovery</ButtonLink>}
      />

      {user.role === "SUPER_ADMIN" && newCount > 0 ? (
        <div className="mb-5 rounded-2xl bg-[#fff6e8] px-4 py-3 text-sm font-medium text-[#8a5a12]">
          {newCount} new {newCount === 1 ? "recovery" : "recoveries"} waiting for review.
        </div>
      ) : null}

      <div className="table-wrap overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>Recovery</th>
              <th>Warehouse</th>
              <th>Type</th>
              <th>Quantity</th>
              <th>From</th>
              <th>Review</th>
            </tr>
          </thead>
          <tbody>
            {recoveries.length === 0 ? (
              <tr>
                <td colSpan={6}>
                  <EmptyState>No recovery records yet.</EmptyState>
                </td>
              </tr>
            ) : (
              recoveries.map((recovery) => {
                const isNew = recovery.status === "ACTIVE" && !recovery.reviewedAt;
                return (
                  <tr key={recovery.id} className={isNew ? "bg-[#fff8ee]" : undefined}>
                    <td>
                      <Link href={`/recovery/${recovery.id}`} className="font-medium text-brand">
                        {recovery.recoveryNumber}
                      </Link>
                      <span className="mt-1 block text-xs text-muted">
                        {formatKarachiDate(recovery.recoveryDate)} ·{" "}
                        {formatKarachiDateTime(recovery.createdAt)}
                      </span>
                    </td>
                    <td>
                      {recovery.warehouse.code} · {passcoZoneName(recovery.warehouse)}
                    </td>
                    <td>{recovery.wheatType === "LOCAL" ? "Local" : "Imported"}</td>
                    <td>
                      Good{" "}
                      {formatStoredQuantity({
                        unit: recovery.goodUnit,
                        kg: recovery.goodKg,
                        bagWeightKg: recovery.goodBagWeightKg,
                        bags: recovery.goodBags,
                      })}
                      <span className="mt-1 block text-xs text-muted">
                        Damaged{" "}
                        {formatStoredQuantity({
                          unit: recovery.damagedUnit,
                          kg: recovery.damagedKg,
                          bagWeightKg: recovery.damagedBagWeightKg,
                          bags: recovery.damagedBags,
                        })}
                      </span>
                    </td>
                    <td>{recovery.recoveredFromName}</td>
                    <td>
                      <StatusBadge
                        tone={
                          recovery.status !== "ACTIVE" ? "muted" : isNew ? "warn" : "ok"
                        }
                      >
                        {recovery.status !== "ACTIVE"
                          ? recovery.status
                          : isNew
                            ? "New"
                            : "Reviewed"}
                      </StatusBadge>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
