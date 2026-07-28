'use strict';

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      ALTER TABLE users ADD COLUMN pending_email VARCHAR(255) NULL AFTER email_verified_at;
    `);
    await queryInterface.sequelize.query(`
      ALTER TABLE email_tokens MODIFY COLUMN type ENUM('verify_email','magic_link','otp','change_email') NOT NULL;
    `);
  },
  async down(queryInterface) {
    await queryInterface.sequelize.query(`
      ALTER TABLE email_tokens MODIFY COLUMN type ENUM('verify_email','magic_link','otp') NOT NULL;
    `);
    await queryInterface.sequelize.query(`
      ALTER TABLE users DROP COLUMN pending_email;
    `);
  },
};
