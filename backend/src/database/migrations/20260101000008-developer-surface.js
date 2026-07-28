'use strict';

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      CREATE TABLE api_keys (
        id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        organization_id   BIGINT UNSIGNED NOT NULL,
        user_id           BIGINT UNSIGNED NOT NULL,
        name              VARCHAR(150) NOT NULL,
        key_prefix        VARCHAR(12) NOT NULL,
        key_hash          CHAR(64) NOT NULL,
        scopes            VARCHAR(500) NOT NULL,
        last_used_at      DATETIME NULL,
        revoked_at        DATETIME NULL,
        created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_api_key_hash (key_hash),
        CONSTRAINT fk_ak_org  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
        CONSTRAINT fk_ak_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB;
    `);

    await queryInterface.sequelize.query(`
      CREATE TABLE webhooks (
        id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        organization_id   BIGINT UNSIGNED NOT NULL,
        url               VARCHAR(500) NOT NULL,
        events            JSON NOT NULL,
        secret_enc        VARBINARY(255) NOT NULL,
        enabled           TINYINT(1) NOT NULL DEFAULT 1,
        created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_wh_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
      ) ENGINE=InnoDB;
    `);

    await queryInterface.sequelize.query(`
      CREATE TABLE email_templates (
        id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        organization_id   BIGINT UNSIGNED NULL,
        type              VARCHAR(75) NOT NULL,
        subject           VARCHAR(255) NOT NULL,
        body_html         MEDIUMTEXT NOT NULL,
        updated_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_template_org_type (organization_id, type)
      ) ENGINE=InnoDB;
    `);

    await queryInterface.sequelize.query(`
      CREATE TABLE notifications (
        id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id           BIGINT UNSIGNED NOT NULL,
        channel           ENUM('email','sms','in_app') NOT NULL,
        type              VARCHAR(75) NOT NULL,
        status            ENUM('queued','sent','failed','read') NOT NULL DEFAULT 'queued',
        payload           JSON NULL,
        created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        read_at           DATETIME NULL,
        CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        INDEX idx_notif_user_status (user_id, status)
      ) ENGINE=InnoDB;
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query('DROP TABLE IF EXISTS notifications;');
    await queryInterface.sequelize.query('DROP TABLE IF EXISTS email_templates;');
    await queryInterface.sequelize.query('DROP TABLE IF EXISTS webhooks;');
    await queryInterface.sequelize.query('DROP TABLE IF EXISTS api_keys;');
  },
};
