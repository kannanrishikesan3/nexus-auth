'use strict';

module.exports = {
  async up(queryInterface) {
    // An Application is a tenant's product that delegates auth to Nexus (e.g. Rishi's
    // "TrustCenter"). It belongs to exactly one organization and owns the credentials that
    // product's backend uses to provision/authenticate its own end users.
    await queryInterface.sequelize.query(`
      CREATE TABLE applications (
        id                 BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        organization_id    BIGINT UNSIGNED NOT NULL,
        name               VARCHAR(150) NOT NULL,
        client_id          VARCHAR(64) NOT NULL,
        client_secret_hash CHAR(64) NOT NULL,
        allowed_origins    VARCHAR(1000) NULL,
        enabled            TINYINT(1) NOT NULL DEFAULT 1,
        created_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_app_client_id (client_id),
        UNIQUE KEY uq_app_secret_hash (client_secret_hash),
        UNIQUE KEY uq_app_org_name (organization_id, name),
        CONSTRAINT fk_app_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
      ) ENGINE=InnoDB;
    `);

    // Marks a user as an END USER of a specific application, as opposed to a member of the
    // tenant itself. This is the distinction that keeps a customer's users out of the Nexus
    // admin console: an end user has application_users rows, a tenant owner/staff member does not.
    await queryInterface.sequelize.query(`
      CREATE TABLE application_users (
        id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        application_id BIGINT UNSIGNED NOT NULL,
        user_id        BIGINT UNSIGNED NOT NULL,
        created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_app_user (application_id, user_id),
        CONSTRAINT fk_au_app  FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE,
        CONSTRAINT fk_au_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB;
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query('DROP TABLE IF EXISTS application_users;');
    await queryInterface.sequelize.query('DROP TABLE IF EXISTS applications;');
  },
};
