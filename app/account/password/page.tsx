import { io } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { ChangePasswordForm } from "@/components/change-password-form";
import { Card, PageHeader } from "@/components/ui";
import { requirePasswordChanged } from "@/lib/dal";

export const instant = false;

export default async function AccountPasswordPage() {
  await io();
  const user = await requirePasswordChanged();

  return (
    <AppShell user={user} title="Change password">
      <PageHeader
        eyebrow="Account"
        title="Change password"
        description="Update the password for your signed-in account."
      />
      <Card className="max-w-lg">
        <h3 className="mb-4 text-lg font-semibold">Update password</h3>
        <ChangePasswordForm />
      </Card>
    </AppShell>
  );
}
