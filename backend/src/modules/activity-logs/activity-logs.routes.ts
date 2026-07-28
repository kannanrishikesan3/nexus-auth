import { Router } from 'express';
import { ActivityLog } from '@models/activity-log.model';
import { authenticate } from '@middleware/authenticate.middleware';

export const activityLogsRouter = Router();
activityLogsRouter.use(authenticate);

/** GET /me/activity — "was that really me" feed, always scoped to the caller. */
activityLogsRouter.get('/', async (req, res) => {
  const page = Math.max(1, Number(req.query.page ?? 1));
  const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize ?? 20)));

  const { rows, count } = await ActivityLog.findAndCountAll({
    where: { userId: req.user!.id },
    limit: pageSize,
    offset: (page - 1) * pageSize,
    order: [['createdAt', 'DESC']],
  });
  res.json({ data: rows, meta: { page, pageSize, total: count } });
});
