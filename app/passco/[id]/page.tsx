import { redirect } from "next/navigation";
import { io } from "next/cache";
import { requireAppUser } from "@/lib/dal";

export const instant = false;

export default async function PasscoReportDetailPage() {
  await io();
  const user = await requireAppUser();
  redirect(user.role === "ADMIN" ? "/warehouse" : "/warehouses");
}
