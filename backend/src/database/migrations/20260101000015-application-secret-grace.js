'use strict';

/**
 * Gives client-secret rotation an overlap window.
 *
 * Rotation was instant and total: the new secret replaced the old one in the same statement, so
 * every call from the integrating product started failing the moment an admin clicked Rotate — with
 * no way to stage the config change. Worse, some of those calls fail silently (background
 * provisioning, webhook verification), so the tenant sees breakage without an obvious cause.
 *
 * The retiring secret now stays valid for a bounded window, and authenticate-application flags each
 * use of it so the tenant can see who still hasn't switched over.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('applications', 'previous_client_secret_hash', {
      type: Sequelize.CHAR(64),
      allowNull: true,
    });
    await queryInterface.addColumn('applications', 'previous_secret_expires_at', {
      type: Sequelize.DATE,
      allowNull: true,
    });
    // Authentication looks the presented secret up by hash across both columns, so the retiring one
    // needs its own index or every call from a not-yet-migrated app becomes a table scan.
    await queryInterface.addIndex('applications', ['previous_client_secret_hash'], {
      name: 'applications_previous_client_secret_hash',
    });
  },

  async down(queryInterface) {
    await queryInterface.removeIndex('applications', 'applications_previous_client_secret_hash');
    await queryInterface.removeColumn('applications', 'previous_secret_expires_at');
    await queryInterface.removeColumn('applications', 'previous_client_secret_hash');
  },
};
