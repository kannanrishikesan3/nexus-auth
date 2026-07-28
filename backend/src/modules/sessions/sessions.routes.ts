import { Router } from 'express';
import { Session } from '@models/session.model';
import { Device } from '@models/device.model';
import { RefreshToken } from '@models/refresh-token.model';
import { authenticate } from '@middleware/authenticate.middleware';
import { NotFoundError } from '@common/errors/AppError';
import { recordAudit } from '@middleware/audit-log.middleware';
import { revokeSessionNow } from '@common/utils/revocation';

export const sessionsRouter = Router();
sessionsRouter.use(authenticate);

/** GET /me/sessions — active sessions list, annotated with which one is the caller's own current session. */
sessionsRouter.get('/', async (req, res) => {
  const sessions = await Session.findAll({
    where: { userId: req.user!.id, isActive: true },
    include: [Device],
    order: [['lastActiveAt', 'DESC']],
  });
  res.json({
    data: sessions.map((s) => ({
      id: s.id,
      ipAddress: s.ipAddress,
      location: s.location,
      device: (s as any).Device ? { label: (s as any).Device.label, isTrusted: (s as any).Device.isTrusted } : null,
      createdAt: s.createdAt,
      lastActiveAt: s.lastActiveAt,
      isCurrent: s.id === req.user!.sessionId,
    })),
  });
});

/** DELETE /me/sessions/:id — revoke one session (e.g. "log out that cafe browser"). */
sessionsRouter.delete('/:id', async (req, res) => {
  const session = await Session.findOne({ where: { id: Number(req.params.id), userId: req.user!.id } });
  if (!session) throw new NotFoundError('Session not found.');

  const anyToken = await RefreshToken.findOne({ where: { sessionId: session.id } });
  if (anyToken) await RefreshToken.update({ revokedAt: new Date() }, { where: { familyId: anyToken.familyId } });
  await revokeSessionNow(session.id); // kill any already-issued access token for this sid immediately
  await session.update({ isActive: false });

  await recordAudit({ req, action: 'session.revoke', targetType: 'session', targetId: session.id });
  res.status(204).send();
});
