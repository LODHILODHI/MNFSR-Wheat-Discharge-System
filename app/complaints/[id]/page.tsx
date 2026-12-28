import { notFound } from "next/navigation";
import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { ComplaintReplyForm, ComplaintReviewForms } from "@/components/complaint-forms";
import { ButtonLink, Card, PageHeader, StatusBadge } from "@/components/ui";
import { requireAppUser } from "@/lib/dal";
import { formatKarachiDateTime } from "@/lib/datetime";
import { getComplaintForUser } from "@/lib/queries";

export const instant = false;

function correctValuesText(value: unknown) {
  if (value && typeof value === "object" && "text" in value) {
    const text = (value as { text?: unknown }).text;
    return typeof text === "string" ? text : "—";
  }
  return "—";
}

export default async function ComplaintDetailPage(
  props: PageProps<"/complaints/[id]">,
) {
  await io();
  const user = await requireAppUser();
  const { id } = await props.params;
  const complaint = await getComplaintForUser(user, id);

  if (!complaint) {
    notFound();
  }

  return (
    <AppShell user={user} title="Complaint">
      <PageHeader
        eyebrow={complaint.warehouse.code}
        title="Complaint detail"
        description={`${complaint.warehouse.name} · ${formatKarachiDateTime(complaint.createdAt)}`}
        actions={
          <ButtonLink href="/complaints" variant="secondary">
            Back to complaints
          </ButtonLink>
        }
      />

      <Card>
        <div className="mb-5 flex items-center justify-between gap-3">
          <h3 className="text-lg font-semibold">
            {complaint.targetType === "DISPATCH"
              ? "Stock Out"
              : complaint.targetType === "RECOVERY"
                ? "Recovery"
                : "Warehouse setup"}
          </h3>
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
        </div>
        <dl className="grid gap-4 md:grid-cols-2">
          <Item label="Raised by" value={complaint.raisedBy.name} />
          <Item
            label="About"
            value={
              complaint.targetType === "DISPATCH"
                ? "Stock Out"
                : complaint.targetType === "RECOVERY"
                  ? "Recovery"
                  : "Warehouse setup"
            }
          />
          <Item label="What is wrong" value={complaint.description} />
          <Item label="Correct values" value={correctValuesText(complaint.correctValues)} />
          {complaint.resolutionNote ? (
            <Item label="Resolution note" value={complaint.resolutionNote} />
          ) : null}
          {complaint.rejectReason ? (
            <Item label="Reject reason" value={complaint.rejectReason} />
          ) : null}
        </dl>
        {complaint.attachments.length > 0 ? (
          <ul className="mt-4 space-y-2 text-sm">
            {complaint.attachments.map((file) => (
              <li key={file.id}>
                <a
                  href={`/api/files/${file.id}`}
                  className="font-medium text-brand"
                  target="_blank"
                  rel="noreferrer"
                >
                  {file.originalName}
                </a>
              </li>
            ))}
          </ul>
        ) : null}
      </Card>

      <Card className="mt-6">
        <h3 className="font-semibold">Replies</h3>
        <div className="mt-4 space-y-3">
          {complaint.messages.map((message) => (
            <div key={message.id} className="rounded-2xl bg-[#f8fbf9] px-4 py-3">
              <p className="text-sm font-medium">
                {message.user.name}
                <span className="ml-2 text-xs font-normal text-muted">
                  {formatKarachiDateTime(message.createdAt)}
                </span>
              </p>
              <p className="mt-1 text-sm">{message.message}</p>
            </div>
          ))}
        </div>
        {complaint.status === "PENDING" ? (
          <div className="mt-5">
            <ComplaintReplyForm complaintId={complaint.id} />
          </div>
        ) : null}
      </Card>

      {user.role === "SUPER_ADMIN" && complaint.status === "PENDING" ? (
        <Card className="mt-6">
          <h3 className="mb-4 font-semibold">Review</h3>
          <ComplaintReviewForms complaintId={complaint.id} />
        </Card>
      ) : null}
    </AppShell>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-mint/60 px-4 py-3">
      <dt className="text-xs font-medium tracking-wide text-muted uppercase">{label}</dt>
      <dd className="mt-1 font-medium whitespace-pre-wrap">{value}</dd>
    </div>
  );
}
