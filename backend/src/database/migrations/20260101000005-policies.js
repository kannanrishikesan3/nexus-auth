'use strict';

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      CREATE TABLE password_policies (
        organization_id   BIGINT UNSIGNED PRIMARY KEY,
        min_length        TINYINT UNSIGNED NOT NULL DEFAULT 12,
        require_upper     TINYINT(1) NOT NULL DEFAULT 1,
        require_number    TINYINT(1) NOT NULL DEFAULT 1,
        require_symbol    TINYINT(1) NOT NULL DEFAULT 1,
        history_count     TINYINT UNSIGNED NOT NULL DEFAULT 5,
        max_age_days      SMALLINT UNSIGNED NULL,
        max_attempts      TINYINT UNSIGNED NOT NULL DEFAULT 5,
        lockout_minutes   SMALLINT UNSIGNED NOT NULL DEFAULT 15,
        CONSTRAINT fk_pp_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
      ) ENGINE=InnoDB;
    `);

    await queryInterface.sequelize.query(`
      CREATE TABLE session_policies (
        organization_id           BIGINT UNSIGNED PRIMARY KEY,
        access_token_ttl_minutes  SMALLINT UNSIGNED NOT NULL DEFAULT 15,
        refresh_token_ttl_days    SMALLINT UNSIGNED NOT NULL DEFAULT 30,
        idle_timeout_minutes      SMALLINT UNSIGNED NOT NULL DEFAULT 60,
        concurrent_session_limit  TINYINT UNSIGNED NULL,
        CONSTRAINT fk_sp_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
      ) ENGINE=InnoDB;
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query('DROP TABLE IF EXISTS session_policies;');
    await queryInterface.sequelize.query('DROP TABLE IF EXISTS password_policies;');
  },
};
