"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { hashPassword, verifyPassword } from "@/lib/password";
import { createSession, deleteSession } from "@/lib/session";
import { getCurrentUser } from "@/lib/dal";
import { getRequestMeta } from "@/lib/request";
import { isLoginRateLimited, recordLoginAttempt } from "@/lib/rate-limit";
import { writeAuditLog } from "@/lib/audit";
import {
  changePasswordSchema,
  loginSchema,
  type AuthFormState,
} from "@/lib/validations/auth";

export async function loginAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  const submittedEmail =
    typeof formData.get("email") === "string"
      ? String(formData.get("email")).trim()
      : "";

  if (!parsed.success) {
    return {
      errors: parsed.error.flatten().fieldErrors,
      email: submittedEmail,
    };
  }

  const { email, password } = parsed.data;
  const { ipAddress, userAgent } = await getRequestMeta();

  if (await isLoginRateLimited(email, ipAddress)) {
    return {
      message: "Too many failed login attempts. Try again in 15 minutes.",
      email,
    };
  }

  const user = await prisma.user.findUnique({ where: { email } });
  const passwordOk = user
    ? await verifyPassword(password, user.passwordHash)
    : false;

  if (!user || !passwordOk || !user.isActive) {
    await recordLoginAttempt(email, ipAddress, false);
    return { message: "Invalid email or password.", email };
  }

  await recordLoginAttempt(email, ipAddress, true);
  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });
  await createSession(user.id, ipAddress, userAgent);
  await writeAuditLog({
    userId: user.id,
    action: "LOGIN",
    entityType: "user",
    entityId: user.id,
  });

  if (user.mustChangePassword) {
    redirect("/change-password");
  }

  if (user.role === "ADMIN" && user.warehouseId) {
    const warehouse = await prisma.warehouse.findUnique({
      where: { id: user.warehouseId },
      select: { setupCompletedAt: true },
    });
    if (!warehouse?.setupCompletedAt) {
      redirect("/warehouse/setup");
    }
  }

  if (user.role === "PROVINCE") {
    redirect("/province");
  }

  redirect("/dashboard");
}

export async function changePasswordAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const parsed = changePasswordSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    newPassword: formData.get("newPassword"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  const dbUser = await prisma.user.findUnique({ where: { id: user.id } });
  if (!dbUser) {
    redirect("/login");
  }

  const currentOk = await verifyPassword(
    parsed.data.currentPassword,
    dbUser.passwordHash,
  );
  if (!currentOk) {
    return { errors: { currentPassword: ["Current password is incorrect."] } };
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await hashPassword(parsed.data.newPassword),
      mustChangePassword: false,
    },
  });

  await writeAuditLog({
    userId: user.id,
    action: "PASSWORD_CHANGE",
    entityType: "user",
    entityId: user.id,
  });

  if (user.role === "ADMIN" && user.warehouseId && !user.setupCompleted) {
    redirect("/warehouse/setup");
  }

  if (user.role === "PROVINCE") {
    redirect("/province");
  }

  redirect("/dashboard");
}

export async function logoutAction() {
  const user = await getCurrentUser();
  if (user) {
    await writeAuditLog({
      userId: user.id,
      action: "LOGOUT",
      entityType: "user",
      entityId: user.id,
    });
  }
  await deleteSession();
  redirect("/login");
}
