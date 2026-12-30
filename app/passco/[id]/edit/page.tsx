import { redirect } from "next/navigation";
import { io } from "next/cache";
import { requireSuperAdmin } from "@/lib/dal";

export const instant = false;

export default async function EditPasscoReportPage() {
  await io();
  await requireSuperAdmin();
  redirect("/warehouses");
}
