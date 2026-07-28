import { Router } from 'express';
import { oauthController } from './oauth.controller';

export const oauthRouter = Router();

oauthRouter.get('/:provider', (req, res) => oauthController.redirect(req, res));
oauthRouter.get('/:provider/callback', (req, res) => oauthController.callback(req, res));
