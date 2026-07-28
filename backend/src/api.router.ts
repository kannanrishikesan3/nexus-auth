import { Router } from 'express';
import { authRouter } from '@modules/auth/auth.routes';
import { oauthRouter } from '@modules/oauth/oauth.routes';
import { adminUsersRouter, meRouter, emailChangeRouter } from '@modules/users/users.routes';
import { organizationsRouter } from '@modules/organizations/organizations.routes';
import { rolesRouter } from '@modules/roles/roles.routes';
import { permissionsRouter } from '@modules/permissions/permissions.routes';
import { passwordPoliciesRouter, sessionPoliciesRouter } from '@modules/policies/policies.routes';
import { authSettingsRouter } from '@modules/policies/auth-settings.routes';
import { identityProvidersRouter, oauthProvidersRouter } from '@modules/identity-providers/identity-providers.routes';
import { sessionsRouter } from '@modules/sessions/sessions.routes';
import { devicesRouter } from '@modules/devices/devices.routes';
import { mfaRouter } from '@modules/mfa/mfa.routes';
import { auditLogsRouter, securityLogsRouter } from '@modules/audit-logs/audit-logs.routes';
import { activityLogsRouter } from '@modules/activity-logs/activity-logs.routes';
import { notificationsRouter } from '@modules/notifications/notifications.routes';
import { apiKeysRouter, myApiKeysRouter } from '@modules/api-keys/api-keys.routes';
import { webhooksRouter } from '@modules/webhooks/webhooks.routes';
import { templatesRouter, emailsRouter, smsRouter } from '@modules/templates/templates.routes';
import { billingRouter } from '@modules/billing/billing.routes';
import { analyticsRouter, reportsRouter } from '@modules/analytics/analytics.routes';
import { introspectionRouter } from '@modules/introspection/introspection.routes';
import { webauthnAuthRouter, passkeysRouter } from '@modules/webauthn/webauthn.routes';
import { provisioningRouter } from '@modules/provisioning/provisioning.routes';
import { applicationPolicyRouter } from '@modules/provisioning/policy.routes';
import { applicationsRouter } from '@modules/applications/applications.routes';

/**
 * Central mount point for every module's routes. Each module owns its own `*.routes.ts`
 * (controller wiring + middleware chain); this file only aggregates them under their
 * path prefix so app.ts stays a one-line mount of `/api/v1`.
 */
export const apiRouter = Router();

apiRouter.use('/auth', authRouter);
apiRouter.use('/auth/oauth', oauthRouter);
apiRouter.use('/me', meRouter);
// Passkey sign-in is public (you are not signed in yet); passkey management is not.
apiRouter.use('/auth/passkey', webauthnAuthRouter);
apiRouter.use('/me/passkeys', passkeysRouter);
apiRouter.use('/email-change', emailChangeRouter);
apiRouter.use('/admin/users', adminUsersRouter);
apiRouter.use('/admin/organizations', organizationsRouter);
apiRouter.use('/admin/roles', rolesRouter);
apiRouter.use('/admin/permissions', permissionsRouter);
apiRouter.use('/admin/password-policies', passwordPoliciesRouter);
apiRouter.use('/admin/session-policies', sessionPoliciesRouter);
apiRouter.use('/admin/auth-settings', authSettingsRouter);
apiRouter.use('/admin/identity-providers', identityProvidersRouter);
apiRouter.use('/admin/oauth-providers', oauthProvidersRouter);
apiRouter.use('/admin/audit-logs', auditLogsRouter);
apiRouter.use('/admin/security-logs', securityLogsRouter);
apiRouter.use('/me/sessions', sessionsRouter);
apiRouter.use('/me/devices', devicesRouter);
apiRouter.use('/me/mfa', mfaRouter);
apiRouter.use('/me/activity', activityLogsRouter);
apiRouter.use('/me/notifications', notificationsRouter);
apiRouter.use('/me/api-keys', myApiKeysRouter);
apiRouter.use('/admin/api-keys', apiKeysRouter);
apiRouter.use('/admin/webhooks', webhooksRouter);
apiRouter.use('/admin/templates', templatesRouter);
apiRouter.use('/admin/emails', emailsRouter);
apiRouter.use('/admin/sms', smsRouter);
apiRouter.use('/admin/billing', billingRouter);
apiRouter.use('/admin/subscriptions', billingRouter);
apiRouter.use('/admin/analytics', analyticsRouter);
apiRouter.use('/admin/reports', reportsRouter);
apiRouter.use('/introspect', introspectionRouter);
apiRouter.use('/provision', provisioningRouter);
apiRouter.use('/policy', applicationPolicyRouter);
apiRouter.use('/admin/applications', applicationsRouter);

// Remaining modules populated as they're implemented — see docs/06-api-design.md for the full surface.
