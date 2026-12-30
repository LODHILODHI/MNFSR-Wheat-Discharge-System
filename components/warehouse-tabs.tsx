import Link from "next/link";
import { Tabs } from "@/components/tabs";
import { ButtonLink, EmptyState, StatusBadge } from "@/components/ui";
import { formatKarachiDate, formatKarachiDateTime } from "@/lib/datetime";
import { formatKg } from "@/lib/decimal";
import { formatStoredQuantity } from "@/lib/quantity-entry";
import { receiptStatus } from "@/lib/receipt-status";

type DispatchRow = {
  id: string;
  challanNumber: string;
  dispatchDate: Date;
  createdAt: Date;
  wheatType: "LOCAL" | "IMPORTED";
  releasedKg: { toString(): string };
  releasedUnit: string;
  releasedBagWeightKg: { toString(): string } | null;
  releasedBags: number | null;
  destinationPlace: string;
  destinationProvince: string;
  status: string;
  createdBy: { name: string };
  receipt: {
    receivedKg: { toString(): string };
    damagedKg: { toString(): string };
  } | null;
};

type RecoveryRow = {
  id: string;
  recoveryNumber: string;
  recoveryDate: Date;
  createdAt: Date;
  wheatType: "LOCAL" | "IMPORTED";
  goodBags: number;
  goodKg: { toString(): string };
  damagedBags: number;
  damagedKg: { toString(): string };
  goodUnit: string;
  damagedUnit: string;
  goodBagWeightKg: { toString(): string } | null;
  damagedBagWeightKg: { toString(): string } | null;
  recoveredFromName: string;
  status: string;
  reviewedAt: Date | null;
};

type ComplaintRow = {
  id: string;
  createdAt: Date;
  targetType: "DISPATCH" | "RECOVERY" | "WAREHOUSE_SETUP";
  status: "PENDING" | "RESOLVED" | "REJECTED";
  raisedBy: { name: string };
};

export function WarehouseTabs({
  overview,
  dispatches,
  recoveries,
  complaints,
  stockOutHref,
  recoveryHref,
  complaintAction,
  changeLogs,
}: {
  overview: React.ReactNode;
  dispatches: DispatchRow[];
  recoveries: RecoveryRow[];
  complaints: ComplaintRow[];
  stockOutHref: string;
  recoveryHref: string;
  complaintAction?: React.ReactNode;
  changeLogs?: React.ReactNode;
}) {
  return (
    <Tabs
      defaultTab="overview"
      tabs={[
        {
          id: "overview",
          label: "Overview",
          hint: "Warehouse stock and warehouse details.",
          content: overview,
        },
        {
          id: "stock-out",
          label: dispatches.length ? `Stock Out · ${dispatches.length}` : "Stock Out",
          hint: "Only Stock Out records from this warehouse.",
          content: (
            <WarehouseStockOutPanel dispatches={dispatches} stockOutHref={stockOutHref} />
          ),
        },
        {
          id: "recovery",
          label: recoveries.length ? `Recovery · ${recoveries.length}` : "Recovery",
          hint: "Only recovery records added into this warehouse.",
          content: (
            <WarehouseRecoveryPanel recoveries={recoveries} recoveryHref={recoveryHref} />
          ),
        },
        {
          id: "complaints",
          label: complaints.length ? `Complaints · ${complaints.length}` : "Complaints",
          hint: "Only complaints raised about this warehouse or its entries.",
          content: (
            <WarehouseComplaintsPanel
              complaints={complaints}
              complaintAction={complaintAction}
            />
          ),
        },
        ...(changeLogs
          ? [
              {
                id: "change-logs",
                label: "Change logs",
                hint: "Stock figure edits for this warehouse. Super Admin only.",
                content: changeLogs,
              },
            ]
          : []),
      ]}
    />
  );
}

function WarehouseStockOutPanel({
  dispatches,
  stockOutHref,
}: {
  dispatches: DispatchRow[];
  stockOutHref: string;
}) {
  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="section-kicker">Dispatch</p>
          <h3 className="mt-1 text-lg font-semibold">Stock Out from this warehouse</h3>
          <p className="mt-1 text-sm text-muted">
            Each row is a truck release recorded against this warehouse.
          </p>
        </div>
        <ButtonLink href={stockOutHref}>New Stock Out</ButtonLink>
      </div>
      <div className="table-wrap overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>Challan</th>
              <th>Type</th>
              <th>Sent</th>
              <th>Received</th>
              <th>Destination</th>
              <th>Status</th>
              <th>Recorded by</th>
            </tr>
          </thead>
          <tbody>
            {dispatches.length === 0 ? (
              <tr>
                <td colSpan={7}>
                  <EmptyState>No Stock Out records for this warehouse yet.</EmptyState>
                </td>
              </tr>
            ) : (
              dispatches.map((dispatch) => {
                const status = receiptStatus(dispatch);
                return (
                <tr key={dispatch.id}>
                  <td>
                    <Link href={`/stock-out/${dispatch.id}`} className="font-medium text-brand">
                      {dispatch.challanNumber}
                    </Link>
                    <span className="mt-1 block text-xs text-muted">
                      {formatKarachiDate(dispatch.dispatchDate)}
                    </span>
                  </td>
                  <td>{dispatch.wheatType === "LOCAL" ? "Local" : "Imported"}</td>
                  <td>
                    {formatStoredQuantity({
                      unit: dispatch.releasedUnit,
                      kg: dispatch.releasedKg,
                      bagWeightKg: dispatch.releasedBagWeightKg,
                      bags: dispatch.releasedBags,
                    })}
                  </td>
                  <td>{dispatch.receipt ? formatKg(dispatch.receipt.receivedKg.toString()) : "—"}</td>
                  <td>{dispatch.destinationPlace || "—"}</td>
                  <td>
                    <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
                  </td>
                  <td>{dispatch.createdBy.name}</td>
                </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function WarehouseRecoveryPanel({
  recoveries,
  recoveryHref,
}: {
  recoveries: RecoveryRow[];
  recoveryHref: string;
}) {
  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="section-kicker">Recovered wheat</p>
          <h3 className="mt-1 text-lg font-semibold">Recovery into this warehouse</h3>
          <p className="mt-1 text-sm text-muted">
            Good bags add stock. Damaged bags stay separate.
          </p>
        </div>
        <ButtonLink href={recoveryHref}>New recovery</ButtonLink>
      </div>
      <div className="table-wrap overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>Recovery</th>
              <th>Type</th>
              <th>Quantity</th>
              <th>From</th>
              <th>Review</th>
            </tr>
          </thead>
          <tbody>
            {recoveries.length === 0 ? (
              <tr>
                <td colSpan={5}>
                  <EmptyState>No recovery records for this warehouse yet.</EmptyState>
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
                        tone={recovery.status !== "ACTIVE" ? "muted" : isNew ? "warn" : "ok"}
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
    </section>
  );
}

function WarehouseComplaintsPanel({
  complaints,
  complaintAction,
}: {
  complaints: ComplaintRow[];
  complaintAction?: React.ReactNode;
}) {
  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="section-kicker">Review</p>
          <h3 className="mt-1 text-lg font-semibold">Complaints for this warehouse</h3>
          <p className="mt-1 text-sm text-muted">
            Includes complaints about this warehouse, its Stock Out, or its recovery.
          </p>
        </div>
        {complaintAction}
      </div>
      <div className="table-wrap overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>Raised</th>
              <th>About</th>
              <th>Status</th>
              <th>By</th>
            </tr>
          </thead>
          <tbody>
            {complaints.length === 0 ? (
              <tr>
                <td colSpan={4}>
                  <EmptyState>No complaints for this warehouse yet.</EmptyState>
                </td>
              </tr>
            ) : (
              complaints.map((complaint) => (
                <tr key={complaint.id}>
                  <td>
                    <Link
                      href={`/complaints/${complaint.id}`}
                      className="font-medium text-brand"
                    >
                      {formatKarachiDateTime(complaint.createdAt)}
                    </Link>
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
    </section>
  );
}
