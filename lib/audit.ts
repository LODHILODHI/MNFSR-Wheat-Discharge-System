import "server-only";
import { prisma } from "@/lib/prisma";
import type { AuditAction, Prisma } from "../generated/prisma/client";

export async function writeAuditLog(input: {
  userId: string;
  action: AuditAction;
  entityType: string;
  entityId: string;
  oldValues?: Prisma.InputJsonValue;
  newValues?: Prisma.InputJsonValue;
  reason?: string;
}) {
  await prisma.auditLog.create({
    data: {
      userId: input.userId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      oldValues: input.oldValues,
      newValues: input.newValues,
      reason: input.reason,
    },
  });
}
