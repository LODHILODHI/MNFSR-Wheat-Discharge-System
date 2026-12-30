import { EmptyState } from "@/components/ui";
import { formatKarachiDateTime } from "@/lib/datetime";

const FIELD_LABELS: Record<string, string> = {
  localMt: "Local",
  importedMt: "Imported",
  openingLocal: "Opening Local",
  openingImported: "Opening Imported",
  openingTotal: "Opening Total",
  shortageTheftLocal: "Shortage / theft Local",
  shortageTheftImported: "Shortage / theft Imported",
  shortageTheftTotal: "Shortage / theft Total",
  damagedPcsirUnfitLocal: "Damaged PCSIR unfit Local",
  damagedPcsirUnfitImported: "Damaged PCSIR unfit Imported",
  damagedPcsirUnfitTotal: "Damaged PCSIR unfit Total",
  damagedFloodLocal: "Damaged flood Local",
  damagedFloodImported: "Damaged flood Imported",
  damagedFloodTotal: "Damaged flood Total",
  deterioratedLocal: "Deteriorated Local",
  deterioratedImported: "Deteriorated Imported",
  deterioratedTotal: "Deteriorated Total",
  totalLossesLocal: "Total losses Local",
  totalLossesImported: "Total losses Imported",
  totalLossesTotal: "Total losses Total",
  dispatchLocal: "Dispatch Local",
  dispatchImported: "Dispatch Imported",
  dispatchTotal: "Dispatch Total",
  closingLocal: "Closing Local",
  closingImported: "Closing Imported",
  closingTotal: "Closing Total",
};

export type WarehouseStockLogRow = {
  id: string;
  createdAt: Date;
  oldValues: unknown;
  newValues: unknown;
  user: { name: string; email: string };
};

function asRecord(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  return value as Record<string, unknown>;
}

function text(value: unknown) {
  return typeof value === "string" ? value : value == null ? "" : String(value);
}

function changedFields(oldValues: unknown, newValues: unknown) {
  const previous = asRecord(oldValues);
  const next = asRecord(newValues);
  return Object.keys(FIELD_LABELS).flatMap((key) => {
    const before = text(previous[key]);
    const after = text(next[key]);
    if (!before && !after) return [];
    if (before === after) return [];
    return [{ key, label: FIELD_LABELS[key], before: before || "—", after: after || "—" }];
  });
}

export function WarehouseStockLogTable({
  logs,
  showWarehouse = true,
}: {
  logs: WarehouseStockLogRow[];
  showWarehouse?: boolean;
}) {
  const columns = showWarehouse ? 4 : 3;

  return (
    <div className="table-wrap overflow-x-auto">
      <table className="data-table">
        <thead>
          <tr>
            <th>When</th>
            {showWarehouse ? <th>Warehouse</th> : null}
            <th>Changed by</th>
            <th>What changed</th>
          </tr>
        </thead>
        <tbody>
          {logs.length === 0 ? (
            <tr>
              <td colSpan={columns}>
                <EmptyState>No warehouse stock edits yet.</EmptyState>
              </td>
            </tr>
          ) : (
            logs.map((log) => {
              const next = asRecord(log.newValues);
              const changes = changedFields(log.oldValues, log.newValues);
              return (
                <tr key={log.id}>
                  <td>{formatKarachiDateTime(log.createdAt)}</td>
                  {showWarehouse ? (
                    <td>
                      {text(next.warehouseCode) || "—"}
                      <span className="mt-1 block text-xs text-muted">
                        {text(next.warehouseName)}
                      </span>
                    </td>
                  ) : null}
                  <td>
                    {log.user.name}
                    <span className="mt-1 block text-xs text-muted">{log.user.email}</span>
                  </td>
                  <td>
                    {changes.length === 0 ? (
                      <span className="text-muted">Stock figures updated.</span>
                    ) : (
                      <ul className="space-y-1 text-sm">
                        {changes.map((change) => (
                          <li key={change.key}>
                            {change.label}: {change.before} → {change.after}
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
