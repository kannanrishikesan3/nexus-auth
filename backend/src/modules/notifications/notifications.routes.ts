import { Router } from 'express';
import { Notification } from '@models/notification.model';
import { authenticate } from '@middleware/authenticate.middleware';
import { NotFoundError } from '@common/errors/AppError';

export const notificationsRouter = Router();
notificationsRouter.use(authenticate);

notificationsRouter.get('/', async (req, res) => {
  const notifications = await Notification.findAll({
    where: { userId: req.user!.id },
    order: [['createdAt', 'DESC']],
    limit: 50,
  });
  res.json({ data: notifications });
});

notificationsRouter.patch('/:id/read', async (req, res) => {
  const notification = await Notification.findOne({ where: { id: Number(req.params.id), userId: req.user!.id } });
  if (!notification) throw new NotFoundError('Notification not found.');
  await notification.update({ status: 'read', readAt: new Date() });
  res.json(notification);
});
