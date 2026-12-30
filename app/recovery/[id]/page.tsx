import { notFound } from "next/navigation";
import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { RecordDeleteForm } from "@/components/record-delete-form";
import { RecoveryReviewForm } from "@/components/recovery-review-form";
import { ButtonLink, Card, PageHeader, StatusBadge } from "@/components/ui";
import { requireAppUser } from "@/lib/dal";
import { formatKarachiDate, formatKarachiDateTime } from "@/lib/datetime";
import { shownJoin, shownText } from "@/lib/display-text";
import { formatKg } from "@/lib/decimal";
import { formatStoredQuantity } from "@/lib/quantity-entry";
import { getRecoveryForUser } from "@/lib/queries";

export const instant = false;

export default async function RecoveryDetailPage(
  props: PageProps<"/recovery/[id]">,
) {
  await io();
  const user = await requireAppUser();
  const { id } = await props.params;
  const recovery = await getRecoveryForUser(user, id);

  if (!recovery) {
    notFound();
  }

  const isNew = recovery.status === "ACTIVE" && !recovery.reviewedAt;

  return (
    <AppShell user={user} title={recovery.recoveryNumber}>
      <PageHeader
        eyebrow={recovery.warehouse.code}
        title={recovery.recoveryNumber}
        description={`${recovery.warehouse.name} · ${formatKarachiDate(recovery.recoveryDate)}`}
        actions={
          <>
            <ButtonLink href="/recovery" variant="secondary">
              Back to Recovery
            </ButtonLink>
            {user.role === "SUPER_ADMIN" ? (
              <>
                <ButtonLink href={`/recovery/${recovery.id}/edit`}>Edit</ButtonLink>
                <RecordDeleteForm kind="recovery" recordId={recovery.id} />
              </>
            ) : null}
          </>
        }
      />

      {user.role === "SUPER_ADMIN" && isNew ? (
        <div className="mb-5">
          <RecoveryReviewForm recoveryId={recovery.id} />
        </div>
      ) : null}

      <Card>
        <div className="mb-5 flex items-center justify-between gap-3">
          <h3 className="text-lg font-semibold">Recovery summary</h3>
          <StatusBadge
            tone={recovery.status !== "ACTIVE" ? "muted" : isNew ? "warn" : "ok"}
          >
            {recovery.status !== "ACTIVE" ? recovery.status : isNew ? "New" : "Reviewed"}
          </StatusBadge>
        </div>
        <dl className="grid gap-4 md:grid-cols-2">
          <Item label="Wheat type" value={recovery.wheatType === "LOCAL" ? "Local" : "Imported"} />
          <Item label="Recovery date" value={formatKarachiDate(recovery.recoveryDate)} />
          <Item label="Place" value={shownText(recovery.place)} />
          <Item label="Recovering officer" value={shownText(recovery.recoveringOfficerName)} />
          <Item
            label="Good stock added"
            value={formatStoredQuantity({
              unit: recovery.goodUnit,
              kg: recovery.goodKg,
              bagWeightKg: recovery.goodBagWeightKg,
              bags: recovery.goodBags,
            })}
          />
          <Item
            label="Damaged stock added"
            value={formatStoredQuantity({
              unit: recovery.damagedUnit,
              kg: recovery.damagedKg,
              bagWeightKg: recovery.damagedBagWeightKg,
              bags: recovery.damagedBags,
            })}
          />
          <Item
            label="Recovered from"
            value={shownJoin([recovery.recoveredFromName, recovery.recoveredFromFather])}
          />
          <Item
            label="CNIC and phone"
            value={shownJoin([recovery.recoveredFromCnic, recovery.recoveredFromPhone])}
          />
          <Item label="Address" value={shownText(recovery.recoveredFromAddress)} />
          <Item label="FIR / case" value={recovery.firCaseNumber || "Not recorded"} />
          <Item label="Reason" value={shownText(recovery.reason)} />
          <Item label="Remarks" value={recovery.remarks || "None"} />
          <Item label="Recorded by" value={recovery.createdBy.name} />
          <Item
            label="Reviewed by"
            value={
              recovery.reviewedBy
                ? `${recovery.reviewedBy.name} · ${formatKarachiDateTime(recovery.reviewedAt ?? recovery.createdAt)}`
                : "Waiting for Super Admin"
            }
          />
        </dl>
      </Card>

      <div className="table-wrap mt-6 overflow-x-auto">
        <div className="border-b border-line px-5 py-4">
          <h3 className="font-semibold">Recovered quantity</h3>
        </div>
        <table className="data-table">
          <thead>
            <tr>
              <th>Quantity</th>
              <th>Condition</th>
            </tr>
          </thead>
          <tbody>
            {recovery.lines.map((line) => (
              <tr key={line.id}>
                <td>{formatKg(line.totalKg)}</td>
                <td>{line.condition === "GOOD" ? "Good" : "Damaged"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Card className="mt-6">
        <h3 className="font-semibold">Photos and documents</h3>
        {recovery.attachments.length === 0 ? (
          <p className="mt-3 text-sm text-muted">No files were attached.</p>
        ) : (
          <ul className="mt-3 grid gap-2 text-sm md:grid-cols-2">
            {recovery.attachments.map((file) => (
              <li key={file.id}>
                <a
                  href={`/api/files/${file.id}`}
                  className="font-medium text-brand"
                  target="_blank"
                  rel="noreferrer"
                >
                  {file.kind.replaceAll("_", " ")} · {file.originalName}
                </a>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </AppShell>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-mint/60 px-4 py-3">
      <dt className="text-xs font-medium tracking-wide text-muted uppercase">{label}</dt>
      <dd className="mt-1 font-medium">{value}</dd>
    </div>
  );
}
