import Link from "next/link";
import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { CreateComplaintButton } from "@/components/create-complaint-button";
import { EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { requireAppUser } from "@/lib/dal";
import { formatKarachiDateTime } from "@/lib/datetime";
import { passcoZoneName } from "@/lib/passco-calc";
import { listComplaintTargets, listComplaintsForUser } from "@/lib/queries";

export const instant = false;

export default async function ComplaintsPage(
  props: PageProps<"/complaints">,
) {
  await io();
  const user = await requireAppUser();
  const searchParams = await props.searchParams;
  const [complaints, targets] = await Promise.all([
    listComplaintsForUser(user),
    user.role === "ADMIN" ? listComplaintTargets(user) : Promise.resolve(null),
  ]);

  return (
    <AppShell user={user} title="Complaints">
      <PageHeader
        eyebrow="Review"
        title="Complaints"
        description={
          user.role === "ADMIN"
            ? "Raise a complaint about your Stock Out, recovery, or warehouse setup, then follow the reply."
            : "Review complaints from warehouse admins, reply, resolve, or reject."
        }
        actions={
          user.role === "ADMIN" && targets ? (
            <CreateComplaintButton
              dispatches={targets.dispatches}
              recoveries={targets.recoveries}
              warehouses={targets.warehouses}
              defaultOpen={searchParams.create === "1"}
            />
          ) : null
        }
      />

      <div className="table-wrap overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>Raised</th>
              <th>Warehouse</th>
              <th>About</th>
              <th>Status</th>
              <th>By</th>
            </tr>
          </thead>
          <tbody>
            {complaints.length === 0 ? (
              <tr>
                <td colSpan={5}>
                  <EmptyState>No complaints yet.</EmptyState>
                </td>
              </tr>
            ) : (
              complaints.map((complaint) => (
                <tr key={complaint.id}>
                  <td>
                    <Link href={`/complaints/${complaint.id}`} className="font-medium text-brand">
                      {formatKarachiDateTime(complaint.createdAt)}
                    </Link>
                  </td>
                  <td>
                    {complaint.warehouse.code} · {passcoZoneName(complaint.warehouse)}
                  </td>
                  <td>
                    {complaint.targetType === "DISPATCH"
                      ? "Stock Out"
                      : complaint.targetType === "RECOVERY"
                        ? "Recovery"
                        : "Warehouse setup"}
                  </td>
                  <td>
                    <StatusBadge
                      tone={
                        complaint.status === "PENDING"
                          ? "warn"
                          : complaint.status === "RESOLVED"
                            ? "ok"
                            : "muted"
                      }
                    >
                      {complaint.status}
                    </StatusBadge>
                  </td>
                  <td>{complaint.raisedBy.name}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
