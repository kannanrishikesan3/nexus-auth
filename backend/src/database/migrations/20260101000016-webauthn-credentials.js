'use strict';

/**
 * Passkeys (WebAuthn credentials).
 *
 * Adds phishing-resistant authentication. TOTP can be relayed — an attacker proxies the login page,
 * the victim types their password and 6-digit code, and the attacker forwards both inside the
 * 30-second window. A WebAuthn assertion is signed over the origin the browser actually connected
 * to, so a credential registered for auth.nexus.example is worthless on a look-alike domain. There
 * is no code for the victim to read out and nothing for the attacker to relay.
 *
 * No secrets in this table: a public key is public. A dump of it authenticates nobody, which is a
 * material difference from password hashes and TOTP seeds.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('webauthn_credentials', {
      id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
      user_id: {
        type: Sequelize.BIGINT.UNSIGNED,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      },
      // Looked up by this on every passkey login — the assertion identifies itself by credential ID,
      // and for usernameless login that is the ONLY thing we have to find the user by.
      credential_id: { type: Sequelize.STRING(255), allowNull: false, unique: true },
      public_key: { type: Sequelize.TEXT, allowNull: false },
      sign_count: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0 },
      transports: { type: Sequelize.STRING(100), allowNull: true },
      aaguid: { type: Sequelize.STRING(64), allowNull: true },
      backed_up: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      user_verified: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      name: { type: Sequelize.STRING(120), allowNull: false, defaultValue: 'Passkey' },
      last_used_at: { type: Sequelize.DATE, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'),
      },
    });

    await queryInterface.addIndex('webauthn_credentials', ['user_id'], {
      name: 'webauthn_credentials_user_id',
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('webauthn_credentials');
  },
};
