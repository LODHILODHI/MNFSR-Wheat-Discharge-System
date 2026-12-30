import { redirect } from "next/navigation";
import { io } from "next/cache";
import { getCurrentUser } from "@/lib/dal";

export const instant = false;

export default async function HomePage() {
  await io();
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  if (user.mustChangePassword) {
    redirect("/change-password");
  }

  if (user.role === "ADMIN" && user.warehouseId && !user.setupCompleted) {
    redirect("/warehouse/setup");
  }

  if (user.role === "PROVINCE") {
    redirect("/province");
  }

  redirect("/dashboard");
}
