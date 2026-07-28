'use strict';

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      CREATE TABLE auth_settings (
        organization_id           BIGINT UNSIGNED PRIMARY KEY,
        allow_signup              TINYINT(1) NOT NULL DEFAULT 1,
        allow_social_login        TINYINT(1) NOT NULL DEFAULT 1,
        allow_passwordless_login  TINYINT(1) NOT NULL DEFAULT 1,
        require_mfa_for_admins    TINYINT(1) NOT NULL DEFAULT 0,
        CONSTRAINT fk_as_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
      ) ENGINE=InnoDB;
    `);
  },
  async down(queryInterface) {
    await queryInterface.sequelize.query('DROP TABLE IF EXISTS auth_settings;');
  },
};
