import { db } from "@/db";
import { auditLogs } from "@/db/schema";
import { getClientIp } from "@/lib/security";

export interface AuditLogInput {
  actorId: string | null;
  actorUsername: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  details?: Record<string, unknown> | null;
  req?: Request;
}

/**
 * Mencatat aktivitas penting (Admin/pengubahan data sensitif) ke tabel audit_logs.
 * Fail-safe: tidak pernah mematahkan alur utama jika logging gagal.
 */
export async function recordAuditLog(input: AuditLogInput): Promise<void> {
  try {
    await db.insert(auditLogs).values({
      actorId: input.actorId,
      actorUsername: input.actorUsername,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId ?? null,
      details: input.details ?? null,
      ipAddress: input.req ? getClientIp(input.req) : null,
    });
  } catch (err) {
    console.warn("Audit log write failed:", err);
  }
}
