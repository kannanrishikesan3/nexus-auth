'use strict';

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      CREATE TABLE roles (
        id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        organization_id   BIGINT UNSIGNED NULL,
        name              VARCHAR(100) NOT NULL,
        description       VARCHAR(255) NULL,
        is_system         TINYINT(1) NOT NULL DEFAULT 0,
        created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_role_name_org (organization_id, name),
        CONSTRAINT fk_roles_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
      ) ENGINE=InnoDB;
    `);

    await queryInterface.sequelize.query(`
      CREATE TABLE permissions (
        id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        key_name          VARCHAR(150) NOT NULL UNIQUE,
        resource          VARCHAR(75) NOT NULL,
        action            VARCHAR(75) NOT NULL,
        description       VARCHAR(255) NULL
      ) ENGINE=InnoDB;
    `);

    await queryInterface.sequelize.query(`
      CREATE TABLE role_permissions (
        role_id           BIGINT UNSIGNED NOT NULL,
        permission_id     BIGINT UNSIGNED NOT NULL,
        PRIMARY KEY (role_id, permission_id),
        CONSTRAINT fk_rp_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
        CONSTRAINT fk_rp_perm FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
      ) ENGINE=InnoDB;
    `);

    await queryInterface.sequelize.query(`
      CREATE TABLE user_roles (
        id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id           BIGINT UNSIGNED NOT NULL,
        role_id           BIGINT UNSIGNED NOT NULL,
        organization_id   BIGINT UNSIGNED NULL,
        granted_by        BIGINT UNSIGNED NULL,
        granted_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_user_role_org (user_id, role_id, organization_id),
        CONSTRAINT fk_ur_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        CONSTRAINT fk_ur_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
        CONSTRAINT fk_ur_org  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
      ) ENGINE=InnoDB;
    `);

    await queryInterface.sequelize.query(`
      CREATE TABLE user_permissions (
        id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id           BIGINT UNSIGNED NOT NULL,
        permission_id     BIGINT UNSIGNED NOT NULL,
        organization_id   BIGINT UNSIGNED NULL,
        effect            ENUM('grant','deny') NOT NULL DEFAULT 'grant',
        UNIQUE KEY uq_user_perm_org (user_id, permission_id, organization_id),
        CONSTRAINT fk_up_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        CONSTRAINT fk_up_perm FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
      ) ENGINE=InnoDB;
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query('DROP TABLE IF EXISTS user_permissions;');
    await queryInterface.sequelize.query('DROP TABLE IF EXISTS user_roles;');
    await queryInterface.sequelize.query('DROP TABLE IF EXISTS role_permissions;');
    await queryInterface.sequelize.query('DROP TABLE IF EXISTS permissions;');
    await queryInterface.sequelize.query('DROP TABLE IF EXISTS roles;');
  },
};
