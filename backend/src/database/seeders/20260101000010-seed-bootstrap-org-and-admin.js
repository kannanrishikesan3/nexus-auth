'use strict';

const argon2 = require('argon2');

const BOOTSTRAP_EMAIL = 'super.admin@nexus-identity.local';
const BOOTSTRAP_PASSWORD = 'SuperAdmin123!'; // DEV ONLY — rotate immediately in any real environment

module.exports = {
  async up(queryInterface) {
    const now = new Date();

    await queryInterface.bulkInsert('organizations', [
      { name: 'Nexus Identity (Platform)', slug: 'platform', plan: 'enterprise', status: 'active', created_at: now, updated_at: now },
    ]);
    const [[org]] = await queryInterface.sequelize.query("SELECT id FROM organizations WHERE slug = 'platform'");

    const passwordHash = await argon2.hash(BOOTSTRAP_PASSWORD, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });

    await queryInterface.bulkInsert('users', [
      {
        name: 'Super Admin',
        email: BOOTSTRAP_EMAIL,
        email_verified_at: now,
        password_hash: passwordHash,
        status: 'active',
        perm_version: 1,
        created_at: now,
        updated_at: now,
      },
    ]);
    const [[user]] = await queryInterface.sequelize.query(`SELECT id FROM users WHERE email = '${BOOTSTRAP_EMAIL}'`);

    await queryInterface.bulkInsert('organization_members', [
      { organization_id: org.id, user_id: user.id, is_primary: true, joined_at: now },
    ]);

    const [[superAdminRole]] = await queryInterface.sequelize.query(
      "SELECT id FROM roles WHERE name = 'super_admin' AND organization_id IS NULL",
    );
    await queryInterface.bulkInsert('user_roles', [
      { user_id: user.id, role_id: superAdminRole.id, organization_id: null, granted_at: now },
    ]);

    await queryInterface.bulkInsert('password_policies', [{ organization_id: org.id }]);
    await queryInterface.bulkInsert('session_policies', [{ organization_id: org.id }]);

    // eslint-disable-next-line no-console
    console.log(`\nSeeded bootstrap Super Admin — email: ${BOOTSTRAP_EMAIL}  password: ${BOOTSTRAP_PASSWORD}\n`);
  },

  async down(queryInterface) {
    const [[user]] = await queryInterface.sequelize.query(`SELECT id FROM users WHERE email = '${BOOTSTRAP_EMAIL}'`);
    if (user) {
      await queryInterface.bulkDelete('user_roles', { user_id: user.id }, {});
      await queryInterface.bulkDelete('organization_members', { user_id: user.id }, {});
      await queryInterface.bulkDelete('users', { id: user.id }, {});
    }
    const [[org]] = await queryInterface.sequelize.query("SELECT id FROM organizations WHERE slug = 'platform'");
    if (org) {
      await queryInterface.bulkDelete('session_policies', { organization_id: org.id }, {});
      await queryInterface.bulkDelete('password_policies', { organization_id: org.id }, {});
      await queryInterface.bulkDelete('organizations', { id: org.id }, {});
    }
  },
};
