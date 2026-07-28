'use strict';

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      CREATE TABLE email_tokens (
        id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id           BIGINT UNSIGNED NOT NULL,
        type              ENUM('verify_email','magic_link','otp') NOT NULL,
        token_hash        CHAR(64) NOT NULL,
        expires_at        DATETIME NOT NULL,
        used_at           DATETIME NULL,
        created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_email_token_hash (token_hash),
        CONSTRAINT fk_et_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB;
    `);

    await queryInterface.sequelize.query(`
      CREATE TABLE password_reset_tokens (
        id                 BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id            BIGINT UNSIGNED NOT NULL,
        token_hash         CHAR(64) NOT NULL,
        initiated_by_admin TINYINT(1) NOT NULL DEFAULT 0,
        expires_at         DATETIME NOT NULL,
        used_at            DATETIME NULL,
        created_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_prt_hash (token_hash),
        CONSTRAINT fk_prt_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB;
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query('DROP TABLE IF EXISTS password_reset_tokens;');
    await queryInterface.sequelize.query('DROP TABLE IF EXISTS email_tokens;');
  },
};
