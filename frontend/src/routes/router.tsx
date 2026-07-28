import { Navigate, Route, Routes } from 'react-router-dom';

import { PublicLayout } from '@/layouts/public-layout';
import { DashboardLayout } from '@/layouts/dashboard-layout';
import { AdminLayout } from '@/layouts/admin-layout';

import { RequireAuth } from './guards/require-auth';
import { PublicOnly } from './guards/public-only';
import { RequireRole } from './guards/require-role';
import { RequirePermission } from './guards/require-permission';
import { RequireTenant } from './guards/require-tenant';
import { RequireMfaEnrollment } from './guards/require-mfa-enrollment';

import { LandingPage } from '@/pages/public/landing';
import { SecurityPage as PublicSecurityPage } from '@/pages/public/security';
import { FeaturesPage } from '@/pages/public/features';
import { PricingPage } from '@/pages/public/pricing';
import { DocsPage } from '@/pages/public/docs';
import { ContactPage } from '@/pages/public/contact';
import { AboutPage } from '@/pages/public/about';

import { LoginPage } from '@/pages/auth/login';
import { RegisterPage } from '@/pages/auth/register';
import { VerifyEmailNoticePage } from '@/pages/auth/verify-email-notice';
import { VerifyEmailPage } from '@/pages/auth/verify-email';
import { MagicLinkVerifyPage } from '@/pages/auth/magic-link-verify';
import { MfaChallengePage } from '@/pages/auth/mfa-challenge';
import { ForgotPasswordPage } from '@/pages/auth/forgot-password';
import { ResetPasswordPage } from '@/pages/auth/reset-password';
import { OAuthCompletePage } from '@/pages/auth/oauth-complete';
import { EmailChangeConfirmPage } from '@/pages/auth/email-change-confirm';

import { NotFoundPage } from '@/pages/errors/not-found';
import { UnauthorizedPage } from '@/pages/errors/unauthorized';
import { NotYourDashboardPage } from '@/pages/errors/not-your-dashboard';

import { DashboardOverviewPage } from '@/pages/dashboard/overview';
import { ProfilePage } from '@/pages/dashboard/profile';
import { SecurityPage } from '@/pages/dashboard/security';
import { DevicesPage } from '@/pages/dashboard/devices';
import { SessionsPage } from '@/pages/dashboard/sessions';
import { ApiKeysPage } from '@/pages/dashboard/api-keys';
import { DashboardAuditLogsPage } from '@/pages/dashboard/audit-logs';
import { NotificationsPage } from '@/pages/dashboard/notifications';
import { DashboardBillingPage } from '@/pages/dashboard/billing';
import { SupportPage } from '@/pages/dashboard/support';

import { AdminDashboardPage } from '@/pages/admin/dashboard';
import { UsersPage } from '@/pages/admin/users';
import { OrganizationsPage } from '@/pages/admin/organizations';
import { RolesPage } from '@/pages/admin/roles';
import { PermissionsPage } from '@/pages/admin/permissions';
import { OAuthProvidersPage } from '@/pages/admin/oauth-providers';
import { IdentityProvidersPage } from '@/pages/admin/identity-providers';
import { AuthSettingsPage } from '@/pages/admin/auth-settings';
import { PasswordPoliciesPage } from '@/pages/admin/password-policies';
import { SessionPoliciesPage } from '@/pages/admin/session-policies';
import { SecurityLogsPage } from '@/pages/admin/security-logs';
import { AdminAuditLogsPage } from '@/pages/admin/audit-logs';
import { AnalyticsPage } from '@/pages/admin/analytics';
import { EmailsPage } from '@/pages/admin/emails';
import { SmsPage } from '@/pages/admin/sms';
import { TemplatesPage } from '@/pages/admin/templates';
import { AdminApiKeysPage } from '@/pages/admin/api-keys';
import { IntegrationPage } from '@/pages/admin/integration';
import { ApplicationsPage } from '@/pages/admin/applications';
import { WebhooksPage } from '@/pages/admin/webhooks';
import { AdminBillingPage } from '@/pages/admin/billing';
import { SubscriptionsPage } from '@/pages/admin/subscriptions';
import { ReportsPage } from '@/pages/admin/reports';
import { AdminSettingsPage } from '@/pages/admin/settings';

export function AppRoutes() {
  return (
    <Routes>
      {/* Public site + auth forms — share the marketing navbar/footer chrome */}
      <Route element={<PublicLayout />}>
        <Route element={<PublicOnly />}>
          <Route index element={<LandingPage />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
          <Route path="forgot-password" element={<ForgotPasswordPage />} />
        </Route>

        <Route path="features" element={<FeaturesPage />} />
        <Route path="security" element={<PublicSecurityPage />} />
        <Route path="pricing" element={<PricingPage />} />
        <Route path="docs" element={<DocsPage />} />
        <Route path="contact" element={<ContactPage />} />
        <Route path="about" element={<AboutPage />} />

        <Route path="verify-email-notice" element={<VerifyEmailNoticePage />} />
        <Route path="verify-email/:token" element={<VerifyEmailPage />} />
        <Route path="magic-link/:token" element={<MagicLinkVerifyPage />} />
        <Route path="email-change/:token" element={<EmailChangeConfirmPage />} />
        <Route path="reset-password" element={<ResetPasswordPage />} />
        <Route path="mfa-challenge" element={<MfaChallengePage />} />
        <Route path="auth/oauth/complete" element={<OAuthCompletePage />} />

        <Route path="*" element={<NotFoundPage />} />
      </Route>

      {/* Authenticated area */}
      <Route element={<RequireAuth />}>
        {/* Shown to end users of a customer's application, who have a valid login but no business here. */}
        <Route path="not-your-dashboard" element={<NotYourDashboardPage />} />

        <Route element={<RequireTenant />}>
        <Route element={<RequireMfaEnrollment />}>
        <Route path="dashboard" element={<DashboardLayout />}>
          <Route index element={<DashboardOverviewPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="security" element={<SecurityPage />} />
          <Route path="devices" element={<DevicesPage />} />
          <Route path="sessions" element={<SessionsPage />} />
          <Route path="api-keys" element={<ApiKeysPage />} />
          <Route path="audit-logs" element={<DashboardAuditLogsPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="billing" element={<DashboardBillingPage />} />
          <Route path="support" element={<SupportPage />} />
        </Route>

        <Route element={<RequireRole />}>
          <Route path="admin" element={<AdminLayout />}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<AdminDashboardPage />} />
            <Route path="unauthorized" element={<UnauthorizedPage />} />

            <Route element={<RequirePermission permission="users:read" />}>
              <Route path="users" element={<UsersPage />} />
            </Route>
            <Route element={<RequirePermission permission="organizations:read" />}>
              <Route path="organizations" element={<OrganizationsPage />} />
            </Route>
            <Route element={<RequirePermission permission="roles:read" />}>
              <Route path="roles" element={<RolesPage />} />
            </Route>
            <Route element={<RequirePermission permission="permissions:read" />}>
              <Route path="permissions" element={<PermissionsPage />} />
            </Route>
            <Route element={<RequirePermission permission="identity_providers:manage" />}>
              <Route path="oauth-providers" element={<OAuthProvidersPage />} />
              <Route path="identity-providers" element={<IdentityProvidersPage />} />
            </Route>
            <Route element={<RequirePermission permission="settings:manage" />}>
              <Route path="auth-settings" element={<AuthSettingsPage />} />
              <Route path="password-policies" element={<PasswordPoliciesPage />} />
              <Route path="session-policies" element={<SessionPoliciesPage />} />
              <Route path="settings" element={<AdminSettingsPage />} />
            </Route>
            <Route element={<RequirePermission permission="security_logs:read" />}>
              <Route path="security-logs" element={<SecurityLogsPage />} />
            </Route>
            <Route element={<RequirePermission permission="audit_logs:read" />}>
              <Route path="audit-logs" element={<AdminAuditLogsPage />} />
            </Route>
            <Route element={<RequirePermission permission="reports:read" />}>
              <Route path="analytics" element={<AnalyticsPage />} />
              <Route path="reports" element={<ReportsPage />} />
            </Route>
            <Route element={<RequirePermission permission="templates:manage" />}>
              <Route path="emails" element={<EmailsPage />} />
              <Route path="sms" element={<SmsPage />} />
              <Route path="templates" element={<TemplatesPage />} />
            </Route>
            <Route element={<RequirePermission permission="api_keys:manage" />}>
              <Route path="api-keys" element={<AdminApiKeysPage />} />
              <Route path="applications" element={<ApplicationsPage />} />
              <Route path="integration" element={<IntegrationPage />} />
            </Route>
            <Route element={<RequirePermission permission="webhooks:manage" />}>
              <Route path="webhooks" element={<WebhooksPage />} />
            </Route>
            <Route element={<RequirePermission permission="billing:read" />}>
              <Route path="billing" element={<AdminBillingPage />} />
            </Route>
            <Route element={<RequirePermission permission="billing:manage" />}>
              <Route path="subscriptions" element={<SubscriptionsPage />} />
            </Route>
          </Route>
        </Route>
        </Route>
        </Route>
      </Route>
    </Routes>
  );
}
