import { redirect } from "next/navigation";
import { io } from "next/cache";
import { requireAppUser } from "@/lib/dal";

export const instant = false;

export default async function NewComplaintPage() {
  await io();
  const user = await requireAppUser();

  if (user.role !== "ADMIN") {
    redirect("/complaints");
  }

  redirect("/complaints?create=1");
}
