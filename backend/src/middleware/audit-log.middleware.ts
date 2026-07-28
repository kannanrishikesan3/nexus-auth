import { Request } from 'express';
import { AuditLog } from '@models/audit-log.model';
import { ActivityLog } from '@models/activity-log.model';
import { webhookQueue } from '@jobs/queues';

interface RecordAuditParams {
  req: Request;
  action: string;
  targetType?: string;
  targetId?: number;
  metadata?: Record<string, unknown>;
  /** Overrides req.user.id — used when the system itself is the actor (e.g. reuse-detection revocation). */
  actorId?: number | null;
  organizationId?: number | null;
}

/**
 * Compliance record — audit_logs is append-only and drives the Admin > Audit Logs / Security Logs
 * pages. Also the single emission point for outbound webhooks: the audit trail and the webhook
 * stream are the same event stream with different sinks, so hooking here means every auditable
 * event is deliverable to subscribers without scattering emit calls across every module.
 */
export async function recordAudit(params: RecordAuditParams): Promise<void> {
  const { req, action, targetType, targetId, metadata, actorId, organizationId } = params;
  const orgId = organizationId ?? req.user?.orgId ?? null;
  const resolvedActorId = actorId !== undefined ? actorId : req.user?.id ?? null;

  await AuditLog.create({
    organizationId: orgId,
    actorId: resolvedActorId,
    action,
    targetType: targetType ?? null,
    targetId: targetId ?? null,
    ipAddress: req.ip ?? null,
    userAgent: req.headers['user-agent'] ?? null,
    metadata: metadata ?? null,
  });

  // Fire-and-forget: a webhook subscriber being slow or a Redis hiccup must never fail or delay
  // the action that produced the event. The worker filters to webhooks actually subscribed to
  // this event name, so enqueuing unconditionally is cheap.
  if (orgId !== null) {
    webhookQueue
      .add('dispatch-webhook', {
        organizationId: orgId,
        event: action,
        payload: {
          action,
          actorId: resolvedActorId,
          targetType: targetType ?? null,
          targetId: targetId ?? null,
          ipAddress: req.ip ?? null,
          metadata: metadata ?? null,
          occurredAt: new Date().toISOString(),
        },
      })
      .catch((err) => console.error('recordAudit - failed to enqueue webhook:', err));
  }
}

/** Product-facing "recent activity" feed — lighter-weight, always scoped to the acting user themself. */
export async function recordActivity(userId: number, event: string, ipAddress?: string | null): Promise<void> {
  await ActivityLog.create({ userId, event, ipAddress: ipAddress ?? null });
}
