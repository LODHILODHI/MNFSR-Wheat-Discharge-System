import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { io } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getSessionToken, hashSessionToken } from "@/lib/session";
import type { Role } from "../generated/prisma/client";

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
  warehouseId: string | null;
  warehouseName: string | null;
  warehouseCode: string | null;
  province: string | null;
  setupCompleted: boolean;
  mustChangePassword: boolean;
};

export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  await io();
  const token = await getSessionToken();
  if (!token) {
    return null;
  }

  const session = await prisma.session.findUnique({
    where: { tokenHash: hashSessionToken(token) },
    include: {
      user: {
        include: {
          warehouse: {
            select: {
              id: true,
              name: true,
              code: true,
              setupCompletedAt: true,
            },
          },
        },
      },
    },
  });

  if (!session || session.expiresAt.getTime() <= Date.now()) {
    return null;
  }

  const { user } = session;
  if (!user.isActive) {
    return null;
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    warehouseId: user.warehouseId,
    warehouseName: user.warehouse?.name ?? null,
    warehouseCode: user.warehouse?.code ?? null,
    province: user.province,
    setupCompleted: Boolean(user.warehouse?.setupCompletedAt),
    mustChangePassword: user.mustChangePassword,
  };
});

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  return user;
}

export async function requirePasswordChanged() {
  const user = await requireUser();
  if (user.mustChangePassword) {
    redirect("/change-password");
  }
  return user;
}

export async function requireAppUser() {
  const user = await requirePasswordChanged();
  if (user.role === "PROVINCE") {
    redirect("/province");
  }
  if (user.role === "ADMIN" && user.warehouseId && !user.setupCompleted) {
    redirect("/warehouse/setup");
  }
  return user;
}

export async function requireProvinceUser() {
  const user = await requirePasswordChanged();
  if (user.role !== "PROVINCE" || !user.province) {
    redirect("/dashboard");
  }
  return user;
}

export async function requireRole(role: Role) {
  const user = role === "ADMIN" ? await requireAppUser() : await requirePasswordChanged();
  if (user.role !== role) {
    redirect("/dashboard");
  }
  return user;
}

export async function requireSuperAdmin() {
  return requireRole("SUPER_ADMIN");
}

export function assertWarehouseAccess(user: SessionUser, warehouseId: string) {
  if (user.role === "SUPER_ADMIN") {
    return;
  }

  if (
    user.role === "ADMIN" &&
    user.warehouseId === warehouseId
  ) {
    return;
  }

  throw new Error("You do not have access to this warehouse.");
}

export function scopedWarehouseId(user: SessionUser, requestedWarehouseId?: string | null) {
  if (user.role === "ADMIN") {
    if (!user.warehouseId) {
      throw new Error("This admin account is not assigned to a warehouse.");
    }
    return user.warehouseId;
  }

  if (user.role === "PROVINCE") {
    throw new Error("Province accounts cannot open warehouse records.");
  }

  return requestedWarehouseId ?? null;
}
