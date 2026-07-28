'use strict';

const PERMISSIONS = [
  ['*:*', '*', '*', 'Wildcard — every permission, every organization (Super Admin only)'],
  ['users:read', 'users', 'read', 'View users'],
  ['users:create', 'users', 'create', 'Create users'],
  ['users:update', 'users', 'update', 'Edit user profile fields'],
  ['users:delete', 'users', 'delete', 'Soft-delete a user'],
  ['users:suspend', 'users', 'suspend', 'Suspend/unsuspend a user'],
  ['users:lock', 'users', 'lock', 'Lock/unlock a user account'],
  ['users:password:reset', 'users', 'password:reset', 'Force a password reset for a user'],
  ['users:verify', 'users', 'verify', 'Manually verify a user email'],
  ['users:mfa:reset', 'users', 'mfa:reset', "Reset a user's MFA enrollment"],
  ['roles:read', 'roles', 'read', 'View roles'],
  ['roles:assign', 'roles', 'assign', 'Assign/revoke roles on a user'],
  ['roles:manage', 'roles', 'manage', 'Create/edit/delete roles and their permission bundles'],
  ['permissions:read', 'permissions', 'read', 'View the permission catalog'],
  ['permissions:assign', 'permissions', 'assign', 'Grant/deny a direct permission override on a user'],
  ['organizations:read', 'organizations', 'read', 'View organizations'],
  ['organizations:manage', 'organizations', 'manage', 'Create/edit organizations and membership'],
  ['identity_providers:read', 'identity_providers', 'read', 'View OAuth/IdP connections'],
  ['identity_providers:manage', 'identity_providers', 'manage', 'Configure OAuth/IdP connections'],
  ['settings:manage', 'settings', 'manage', 'Edit auth/password/session policy settings'],
  ['security_logs:read', 'security_logs', 'read', 'View security logs'],
  ['audit_logs:read', 'audit_logs', 'read', 'View audit logs'],
  ['reports:read', 'reports', 'read', 'View analytics/reports'],
  ['templates:manage', 'templates', 'manage', 'Edit email/SMS templates'],
  ['api_keys:manage', 'api_keys', 'manage', 'Create/revoke API keys'],
  ['webhooks:manage', 'webhooks', 'manage', 'Create/edit/delete webhooks'],
  ['billing:read', 'billing', 'read', 'View billing/subscription state'],
  ['billing:manage', 'billing', 'manage', 'Change plan/subscription'],
];

const ROLES = [
  { name: 'super_admin', description: 'Platform operator — every permission, every organization', perms: ['*:*'] },
  {
    name: 'admin',
    description: 'Tenant owner',
    perms: [
      'users:read', 'users:create', 'users:update', 'users:delete', 'users:suspend', 'users:lock',
      'users:password:reset', 'users:verify', 'users:mfa:reset',
      'roles:read', 'roles:assign', 'roles:manage', 'permissions:read', 'permissions:assign',
      'organizations:read', 'organizations:manage',
      'identity_providers:read', 'identity_providers:manage', 'settings:manage',
      'security_logs:read', 'audit_logs:read', 'reports:read', 'templates:manage',
      'api_keys:manage', 'webhooks:manage', 'billing:read', 'billing:manage',
    ],
  },
  {
    name: 'manager',
    description: 'Team lead',
    perms: ['users:read', 'users:create', 'users:update', 'roles:read', 'roles:assign'],
  },
  {
    name: 'support',
    description: 'Help desk',
    perms: ['users:read', 'users:update', 'users:password:reset', 'users:verify', 'users:mfa:reset', 'users:lock'],
  },
  {
    name: 'auditor',
    description: 'Compliance — read-only',
    perms: ['audit_logs:read', 'security_logs:read', 'reports:read', 'users:read', 'organizations:read'],
  },
  {
    name: 'developer',
    description: 'Tenant engineer',
    perms: ['api_keys:manage', 'webhooks:manage', 'identity_providers:read', 'reports:read'],
  },
  { name: 'user', description: 'End user — permissions over own resources only', perms: [] },
  { name: 'guest', description: 'Unauthenticated/limited — no permissions', perms: [] },
];

module.exports = {
  async up(queryInterface) {
    const now = new Date();

    await queryInterface.bulkInsert(
      'permissions',
      PERMISSIONS.map(([keyName, resource, action, description]) => ({
        key_name: keyName,
        resource,
        action,
        description,
      })),
    );

    await queryInterface.bulkInsert(
      'roles',
      ROLES.map((r) => ({
        organization_id: null,
        name: r.name,
        description: r.description,
        is_system: true,
        created_at: now,
      })),
    );

    const [permRows] = await queryInterface.sequelize.query('SELECT id, key_name FROM permissions');
    const permIdByKey = Object.fromEntries(permRows.map((p) => [p.key_name, p.id]));

    const [roleRows] = await queryInterface.sequelize.query(
      "SELECT id, name FROM roles WHERE organization_id IS NULL",
    );
    const roleIdByName = Object.fromEntries(roleRows.map((r) => [r.name, r.id]));

    const rolePermissionRows = [];
    for (const role of ROLES) {
      for (const permKey of role.perms) {
        rolePermissionRows.push({ role_id: roleIdByName[role.name], permission_id: permIdByKey[permKey] });
      }
    }
    if (rolePermissionRows.length) {
      await queryInterface.bulkInsert('role_permissions', rolePermissionRows);
    }
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('role_permissions', null, {});
    await queryInterface.bulkDelete('roles', { organization_id: null }, {});
    await queryInterface.bulkDelete('permissions', null, {});
  },
};
