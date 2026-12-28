import { redirect } from "next/navigation";
import { io } from "next/cache";
import { AuthScreen } from "@/components/auth-screen";
import { ChangePasswordForm } from "@/components/change-password-form";
import { requireUser } from "@/lib/dal";

export const instant = false;

export default async function ChangePasswordPage() {
  await io();
  const user = await requireUser();

  if (!user.mustChangePassword) {
    redirect("/account/password");
  }

  return (
    <AuthScreen
      title="Change your password"
      subtitle="For security, you must set a new password before using the system."
    >
      <ChangePasswordForm />
    </AuthScreen>
  );
}
