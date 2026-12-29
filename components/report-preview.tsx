import type { BuiltReport } from "@/lib/reports";

const PREVIEW_LIMIT = 200;

export function ReportPreview({
  report,
  showAll = false,
}: {
  report: BuiltReport;
  showAll?: boolean;
}) {
  return (
    <div className="space-y-5">
      {report.sheets.map((sheet) => {
        const previewRows = showAll ? sheet.rows : sheet.rows.slice(0, PREVIEW_LIMIT);
        return (
          <div key={sheet.name} className="table-wrap overflow-x-auto">
            <div className="border-b border-line px-5 py-4">
              <h3 className="font-semibold">{sheet.name}</h3>
              <p className="text-sm text-muted">
                {sheet.rows.length} row{sheet.rows.length === 1 ? "" : "s"}
                {!showAll && sheet.rows.length > PREVIEW_LIMIT
                  ? `. Showing first ${PREVIEW_LIMIT}. Download the file for the full list.`
                  : "."}
              </p>
            </div>
            {sheet.rows.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-muted">No rows for these filters.</p>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    {sheet.columns.map((column) => (
                      <th key={column.key}>{column.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewRows.map((row, index) => (
                    <tr key={`${sheet.name}-${index}`}>
                      {sheet.columns.map((column) => (
                        <td key={column.key} className="whitespace-nowrap">
                          {row[column.key] || "—"}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        );
      })}
    </div>
  );
}
