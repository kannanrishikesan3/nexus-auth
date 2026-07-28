'use strict';

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      CREATE TABLE organizations (
        id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        name              VARCHAR(150) NOT NULL,
        slug              VARCHAR(150) NOT NULL UNIQUE,
        plan              ENUM('free','pro','enterprise') NOT NULL DEFAULT 'free',
        status            ENUM('active','suspended') NOT NULL DEFAULT 'active',
        created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB;
    `);

    await queryInterface.sequelize.query(`
      CREATE TABLE users (
        id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        name              VARCHAR(150) NOT NULL,
        email             VARCHAR(255) NOT NULL UNIQUE,
        email_verified_at DATETIME NULL,
        password_hash     VARCHAR(255) NULL,
        phone             VARCHAR(30)  NULL,
        photo_url         VARCHAR(500) NULL,
        company           VARCHAR(150) NULL,
        timezone          VARCHAR(64)  NOT NULL DEFAULT 'UTC',
        locale            VARCHAR(10)  NOT NULL DEFAULT 'en',
        status            ENUM('pending_verification','active','suspended','locked') NOT NULL DEFAULT 'pending_verification',
        locked_until      DATETIME NULL,
        mfa_enabled       TINYINT(1) NOT NULL DEFAULT 0,
        perm_version      INT UNSIGNED NOT NULL DEFAULT 1,
        last_login_at     DATETIME NULL,
        created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        deleted_at        DATETIME NULL,
        INDEX idx_users_status (status),
        INDEX idx_users_deleted_at (deleted_at)
      ) ENGINE=InnoDB;
    `);

    await queryInterface.sequelize.query(`
      CREATE TABLE organization_members (
        id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        organization_id   BIGINT UNSIGNED NOT NULL,
        user_id           BIGINT UNSIGNED NOT NULL,
        is_primary        TINYINT(1) NOT NULL DEFAULT 1,
        joined_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_org_member (organization_id, user_id),
        CONSTRAINT fk_om_org  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
        CONSTRAINT fk_om_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB;
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query('DROP TABLE IF EXISTS organization_members;');
    await queryInterface.sequelize.query('DROP TABLE IF EXISTS users;');
    await queryInterface.sequelize.query('DROP TABLE IF EXISTS organizations;');
  },
};
