"use client";

import { useRouter } from "next/navigation";

export function PasscoReportPicker({
  reports,
  currentId,
  hrefPattern = "/passco/:id",
}: {
  reports: Array<{ id: string; label: string }>;
  currentId: string;
  hrefPattern?: string;
}) {
  const router = useRouter();

  return (
    <label className="block min-w-0 flex-1 text-sm">
      <span className="mb-1 block text-xs font-semibold tracking-[0.08em] text-muted uppercase">
        Choose report
      </span>
      <select
        className="field"
        value={currentId}
        onChange={(event) => {
          router.push(hrefPattern.replace(":id", event.target.value));
        }}
      >
        {reports.map((report) => (
          <option key={report.id} value={report.id}>
            {report.label}
          </option>
        ))}
      </select>
    </label>
  );
}
