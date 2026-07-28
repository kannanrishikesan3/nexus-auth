'use strict';

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      CREATE TABLE mfa_secrets (
        id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id           BIGINT UNSIGNED NOT NULL UNIQUE,
        secret_encrypted  VARBINARY(255) NOT NULL,
        confirmed_at      DATETIME NULL,
        created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_mfa_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB;
    `);

    await queryInterface.sequelize.query(`
      CREATE TABLE mfa_recovery_codes (
        id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id           BIGINT UNSIGNED NOT NULL,
        code_hash         CHAR(64) NOT NULL,
        used_at           DATETIME NULL,
        created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_mfarc_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB;
    `);

    await queryInterface.sequelize.query(`
      CREATE TABLE oauth_accounts (
        id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id           BIGINT UNSIGNED NOT NULL,
        provider          ENUM('google','github','microsoft','apple','linkedin','facebook') NOT NULL,
        provider_user_id  VARCHAR(255) NOT NULL,
        access_token_enc  VARBINARY(1024) NULL,
        refresh_token_enc VARBINARY(1024) NULL,
        linked_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_oauth_provider_user (provider, provider_user_id),
        CONSTRAINT fk_oauth_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB;
    `);

    await queryInterface.sequelize.query(`
      CREATE TABLE identity_providers (
        id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        organization_id   BIGINT UNSIGNED NOT NULL,
        provider          VARCHAR(50) NOT NULL,
        client_id         VARCHAR(255) NULL,
        client_secret_enc VARBINARY(1024) NULL,
        scopes            VARCHAR(500) NULL,
        enabled           TINYINT(1) NOT NULL DEFAULT 0,
        UNIQUE KEY uq_idp_org_provider (organization_id, provider),
        CONSTRAINT fk_idp_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
      ) ENGINE=InnoDB;
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query('DROP TABLE IF EXISTS identity_providers;');
    await queryInterface.sequelize.query('DROP TABLE IF EXISTS oauth_accounts;');
    await queryInterface.sequelize.query('DROP TABLE IF EXISTS mfa_recovery_codes;');
    await queryInterface.sequelize.query('DROP TABLE IF EXISTS mfa_secrets;');
  },
};
