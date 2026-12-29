import { getCurrentUser } from "@/lib/dal";
import {
  buildReport,
  parseReportFilters,
  reportFileName,
  reportToCsv,
  reportToExcel,
} from "@/lib/reports";

export const instant = false;

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.mustChangePassword) {
    return new Response("Unauthorized", { status: 401 });
  }

  if (user.role === "ADMIN" && (!user.warehouseId || !user.setupCompleted)) {
    return new Response("Forbidden", { status: 403 });
  }

  const url = new URL(request.url);
  const searchParams = Object.fromEntries(url.searchParams.entries());
  const filters = parseReportFilters(user, searchParams);
  const format = url.searchParams.get("format") === "csv" ? "csv" : "xls";
  const report = await buildReport(user, filters);
  const body = format === "csv" ? reportToCsv(report) : reportToExcel(report);

  return new Response(body, {
    headers: {
      "Content-Type":
        format === "csv"
          ? "text/csv; charset=utf-8"
          : "application/vnd.ms-excel; charset=utf-8",
      "Content-Disposition": `attachment; filename="${reportFileName(report, format)}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
