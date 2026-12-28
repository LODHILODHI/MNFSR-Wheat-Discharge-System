import { redirect } from "next/navigation";
import { io } from "next/cache";
import { requireSuperAdmin } from "@/lib/dal";

export const instant = false;

export default async function NewWarehousePage() {
  await io();
  await requireSuperAdmin();
  redirect("/warehouses?create=1");
}
