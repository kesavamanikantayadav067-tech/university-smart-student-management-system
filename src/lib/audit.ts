import { Role, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export interface AuditInput {
  universityId?: string | null;
  actorId: string;
  actorEmail: string;
  actorRole: Role;
  action: string;
  entityType: string;
  entityId: string;
  details?: Record<string, unknown>;
  ipAddress?: string | null;
}

/**
 * Writes an immutable audit trail entry for sensitive platform & university actions.
 */
export async function logAudit(input: AuditInput) {
  return prisma.auditLog.create({
    data: {
      universityId: input.universityId ?? null,
      actorId: input.actorId,
      actorEmail: input.actorEmail,
      actorRole: input.actorRole,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      detailsJson: (input.details ?? {}) as Prisma.InputJsonValue,
      ipAddress: input.ipAddress ?? "internal",
    },
  });
}
