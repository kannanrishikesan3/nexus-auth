import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '@middleware/authenticate.middleware';
import { validate } from '@middleware/validate.middleware';
import { rateLimiter } from '@middleware/rate-limit.middleware';
import { sendSession } from '@modules/auth/auth.controller';
import { webauthnService } from './webauthn.service';

/**
 * Two routers, because the two halves have opposite access rules: you must already be signed in to
 * ADD a passkey (it's an account change), and you must not need to be to USE one (it's a login).
 */

// ---- Public: signing in with a passkey ------------------------------------
export const webauthnAuthRouter = Router();

/**
 * Bounded because each call writes a challenge to Redis and this endpoint is unauthenticated.
 * Keyed on IP rather than email — email is optional here, and usernameless sign-in sends none.
 */
const passkeyCeremonyLimiter = rateLimiter({
  keyPrefix: 'webauthn-options',
  limit: 20,
  windowSeconds: 60,
  keyFn: (req) => req.ip ?? 'unknown',
});

const optionsSchema = z.object({ email: z.string().email().optional() });

webauthnAuthRouter.post('/options', passkeyCeremonyLimiter, validate(optionsSchema), async (req, res) => {
  res.json(await webauthnService.authenticationOptions(req.body.email));
});

const verifySchema = z.object({
  ceremonyId: z.string().min(1),
  // The raw WebAuthn response is passed through to the library, which validates its shape; a schema
  // here would only duplicate that and drift from the spec as it evolves.
  response: z.record(z.unknown()),
});

webauthnAuthRouter.post('/verify', validate(verifySchema), async (req, res) => {
  const session = await webauthnService.verifyAuthentication(req.body.ceremonyId, req.body.response as never, req);
  // Shared with password/OAuth/magic-link logins so the refresh cookie and body never drift.
  sendSession(res, session);
});

// ---- Authenticated: managing your own passkeys ---------------------------
export const passkeysRouter = Router();
passkeysRouter.use(authenticate);

passkeysRouter.get('/', async (req, res) => {
  res.json({ data: await webauthnService.list(req.user!.id) });
});

passkeysRouter.post('/register/options', async (req, res) => {
  res.json(await webauthnService.registrationOptions(req.user!.id));
});

const registerSchema = z.object({
  response: z.record(z.unknown()),
  name: z.string().max(120).optional(),
});

passkeysRouter.post('/register/verify', validate(registerSchema), async (req, res) => {
  const created = await webauthnService.verifyRegistration(
    req.user!.id,
    req.body.response as never,
    req.body.name,
    req,
  );
  res.status(201).json(created);
});

const renameSchema = z.object({ name: z.string().min(1).max(120) });

passkeysRouter.patch('/:id', validate(renameSchema), async (req, res) => {
  res.json(await webauthnService.rename(req.user!.id, Number(req.params.id), req.body.name, req));
});

passkeysRouter.delete('/:id', async (req, res) => {
  await webauthnService.remove(req.user!.id, Number(req.params.id), req);
  res.status(204).send();
});
