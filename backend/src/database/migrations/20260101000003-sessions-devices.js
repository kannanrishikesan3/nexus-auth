'use strict';

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      CREATE TABLE devices (
        id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id           BIGINT UNSIGNED NOT NULL,
        fingerprint       VARCHAR(128) NOT NULL,
        label             VARCHAR(150) NULL,
        user_agent        VARCHAR(500) NULL,
        first_seen_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        last_seen_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        is_trusted        TINYINT(1) NOT NULL DEFAULT 0,
        UNIQUE KEY uq_device_user_fp (user_id, fingerprint),
        CONSTRAINT fk_devices_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB;
    `);

    await queryInterface.sequelize.query(`
      CREATE TABLE sessions (
        id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id           BIGINT UNSIGNED NOT NULL,
        device_id         BIGINT UNSIGNED NOT NULL,
        ip_address        VARCHAR(45) NOT NULL,
        location          VARCHAR(150) NULL,
        is_active         TINYINT(1) NOT NULL DEFAULT 1,
        created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        last_active_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        expires_at        DATETIME NOT NULL,
        CONSTRAINT fk_sessions_user   FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        CONSTRAINT fk_sessions_device FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE,
        INDEX idx_sessions_user_active (user_id, is_active)
      ) ENGINE=InnoDB;
    `);

    await queryInterface.sequelize.query(`
      CREATE TABLE refresh_tokens (
        id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id           BIGINT UNSIGNED NOT NULL,
        device_id         BIGINT UNSIGNED NOT NULL,
        session_id        BIGINT UNSIGNED NOT NULL,
        token_hash        CHAR(64) NOT NULL,
        family_id         CHAR(36) NOT NULL,
        used_at           DATETIME NULL,
        revoked_at        DATETIME NULL,
        expires_at        DATETIME NOT NULL,
        created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_refresh_hash (token_hash),
        INDEX idx_refresh_family (family_id),
        CONSTRAINT fk_rt_user    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        CONSTRAINT fk_rt_device  FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE,
        CONSTRAINT fk_rt_session FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
      ) ENGINE=InnoDB;
    `);

    await queryInterface.sequelize.query(`
      CREATE TABLE login_attempts (
        id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        email             VARCHAR(255) NOT NULL,
        ip_address        VARCHAR(45) NOT NULL,
        success           TINYINT(1) NOT NULL,
        attempted_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_attempts_email_time (email, attempted_at),
        INDEX idx_attempts_ip_time (ip_address, attempted_at)
      ) ENGINE=InnoDB;
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query('DROP TABLE IF EXISTS login_attempts;');
    await queryInterface.sequelize.query('DROP TABLE IF EXISTS refresh_tokens;');
    await queryInterface.sequelize.query('DROP TABLE IF EXISTS sessions;');
    await queryInterface.sequelize.query('DROP TABLE IF EXISTS devices;');
  },
};
