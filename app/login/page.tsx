import { redirect } from "next/navigation";
import { io } from "next/cache";
import { AuthScreen } from "@/components/auth-screen";
import { LoginForm } from "@/components/login-form";
import { getCurrentUser } from "@/lib/dal";
import { prisma } from "@/lib/prisma";

export const instant = false;

export default async function LoginPage() {
  await io();
  const user = await getCurrentUser();

  if (user?.mustChangePassword) {
    redirect("/change-password");
  }

  if (user) {
    redirect("/dashboard");
  }

  const showLocalAccounts = process.env.NODE_ENV !== "production";
  const superAdminEmail =
    process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase() ??
    "superadmin@mnfsr-wheat.local";
  const superAdmin = showLocalAccounts
    ? await prisma.user.findUnique({
        where: { email: superAdminEmail },
        select: { mustChangePassword: true },
      })
    : null;

  return (
    <AuthScreen
      title="Sign in"
      subtitle="Use the email issued by MNFSR. Public registration is not available."
    >
      <LoginForm />
      {showLocalAccounts ? (
        <div className="mt-5 rounded-2xl border border-line bg-mint px-4 py-3 text-xs text-foreground">
          <p className="font-semibold">Local test accounts</p>
          <p className="mt-2">
            Super Admin: <span className="font-medium">{superAdminEmail}</span>
            <br />
            {superAdmin?.mustChangePassword ? (
              <>
                Password:{" "}
                <span className="font-medium">
                  {process.env.SUPER_ADMIN_PASSWORD}
                </span>
              </>
            ) : (
              <>Password: use the password set after the first login.</>
            )}
          </p>
          <p className="mt-2">
            Warehouse admin:{" "}
            <span className="font-medium">admin.isb01@mnfsr-wheat.local</span>
            <br />
            Password: <span className="font-medium">IsbAdmin@2026</span>
          </p>
        </div>
      ) : null}
    </AuthScreen>
  );
}
