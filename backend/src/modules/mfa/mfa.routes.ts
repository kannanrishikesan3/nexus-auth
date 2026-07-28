import { Router } from 'express';
import { User } from '@models/user.model';
import { authenticate } from '@middleware/authenticate.middleware';
import { validate } from '@middleware/validate.middleware';
import { mfaConfirmSchema, mfaDisableSchema } from './dto/mfa.dto';
import { mfaService } from './mfa.service';

export const mfaRouter = Router();
mfaRouter.use(authenticate);

async function currentUser(req: import('express').Request) {
  return (await User.findByPk(req.user!.id))!;
}

mfaRouter.post('/enable', async (req, res) => {
  res.status(200).json(await mfaService.startEnrollment(await currentUser(req)));
});

mfaRouter.post('/confirm', validate(mfaConfirmSchema), async (req, res) => {
  const recoveryCodes = await mfaService.confirmEnrollment(await currentUser(req), req.body.code, req);
  res.status(200).json({ recoveryCodes });
});

mfaRouter.post('/disable', validate(mfaDisableSchema), async (req, res) => {
  await mfaService.disable(await currentUser(req), req.body.password, req);
  res.status(200).json({ message: 'MFA disabled.' });
});

mfaRouter.get('/recovery-codes', async (req, res) => {
  res.json({ remaining: await mfaService.remainingRecoveryCodeCount(req.user!.id) });
});

mfaRouter.post('/recovery-codes/regenerate', async (req, res) => {
  const recoveryCodes = await mfaService.regenerateRecoveryCodes(await currentUser(req), req);
  res.status(200).json({ recoveryCodes });
});
