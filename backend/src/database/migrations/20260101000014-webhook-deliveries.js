'use strict';

module.exports = {
  async up(queryInterface) {
    // One row per delivery ATTEMPT (not per event), so a retried event produces several rows and
    // the tenant can see exactly how many tries it took and why the earlier ones failed.
    await queryInterface.sequelize.query(`
      CREATE TABLE webhook_deliveries (
        id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        webhook_id     BIGINT UNSIGNED NOT NULL,
        event          VARCHAR(100) NOT NULL,
        attempt        SMALLINT UNSIGNED NOT NULL DEFAULT 1,
        success        TINYINT(1) NOT NULL DEFAULT 0,
        status_code    SMALLINT UNSIGNED NULL,
        error          VARCHAR(500) NULL,
        duration_ms    INT UNSIGNED NULL,
        payload        JSON NULL,
        created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_wd_webhook FOREIGN KEY (webhook_id) REFERENCES webhooks(id) ON DELETE CASCADE,
        INDEX idx_wd_webhook_time (webhook_id, created_at),
        INDEX idx_wd_success (webhook_id, success)
      ) ENGINE=InnoDB;
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query('DROP TABLE IF EXISTS webhook_deliveries;');
  },
};
