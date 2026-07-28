import { Router } from 'express';
import { Device } from '@models/device.model';
import { Session } from '@models/session.model';
import { RefreshToken } from '@models/refresh-token.model';
import { authenticate } from '@middleware/authenticate.middleware';
import { NotFoundError } from '@common/errors/AppError';
import { recordAudit } from '@middleware/audit-log.middleware';
import { revokeSessionNow } from '@common/utils/revocation';

export const devicesRouter = Router();
devicesRouter.use(authenticate);

/** GET /me/devices — every device that has ever completed a login, trusted or not. */
devicesRouter.get('/', async (req, res) => {
  const devices = await Device.findAll({ where: { userId: req.user!.id }, order: [['lastSeenAt', 'DESC']] });
  res.json({ data: devices });
});

/** DELETE /me/devices/:id — forget a device: revokes any live sessions/refresh tokens tied to it too. */
devicesRouter.delete('/:id', async (req, res) => {
  const device = await Device.findOne({ where: { id: Number(req.params.id), userId: req.user!.id } });
  if (!device) throw new NotFoundError('Device not found.');

  const sessions = await Session.findAll({ where: { deviceId: device.id, userId: req.user!.id } });
  for (const session of sessions) {
    const anyToken = await RefreshToken.findOne({ where: { sessionId: session.id } });
    if (anyToken) await RefreshToken.update({ revokedAt: new Date() }, { where: { familyId: anyToken.familyId } });
    await revokeSessionNow(session.id); // kill any already-issued access token for this sid immediately
    await session.update({ isActive: false });
  }
  await device.destroy();

  await recordAudit({ req, action: 'device.revoke', targetType: 'device', targetId: device.id });
  res.status(204).send();
});
