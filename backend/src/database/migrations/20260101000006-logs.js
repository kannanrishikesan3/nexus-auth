'use strict';

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      CREATE TABLE audit_logs (
        id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        organization_id   BIGINT UNSIGNED NULL,
        actor_id          BIGINT UNSIGNED NULL,
        action            VARCHAR(100) NOT NULL,
        target_type       VARCHAR(50) NULL,
        target_id         BIGINT UNSIGNED NULL,
        ip_address        VARCHAR(45) NULL,
        user_agent        VARCHAR(500) NULL,
        metadata          JSON NULL,
        created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_audit_org_time (organization_id, created_at),
        INDEX idx_audit_actor (actor_id),
        INDEX idx_audit_action (action)
      ) ENGINE=InnoDB;
    `);

    await queryInterface.sequelize.query(`
      CREATE TABLE activity_logs (
        id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id           BIGINT UNSIGNED NOT NULL,
        event             VARCHAR(100) NOT NULL,
        ip_address        VARCHAR(45) NULL,
        created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_activity_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        INDEX idx_activity_user_time (user_id, created_at)
      ) ENGINE=InnoDB;
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query('DROP TABLE IF EXISTS activity_logs;');
    await queryInterface.sequelize.query('DROP TABLE IF EXISTS audit_logs;');
  },
};
