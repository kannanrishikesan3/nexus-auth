import { sequelize } from '@config/database';
import { Application } from '@models/application.model';
import { ApplicationUser } from '@models/application-user.model';
import { Organization } from '@models/organization.model';
import { OrganizationMember } from '@models/organization-member.model';
import { Role } from '@models/role.model';
import { UserRole } from '@models/user-role.model';
import { User } from '@models/user.model';

/**
 * One-off repair for users that an earlier version of /provision wrongly treated as new tenant
 * owners: each got their OWN organization plus the `admin` role, which let an end user of a
 * customer's product reach the Nexus admin console.
 *
 * Pass the application these users actually belong to; they get moved into that application's
 * organization as plain `user`-role end users, and their bogus solo organizations are deleted.
 *
 * Usage: npx ts-node -r tsconfig-paths/register src/scripts/backfill-fix-end-users.ts <applicationId> <email> [email...]
 */
async function main() {
  const [applicationIdArg, ...emails] = process.argv.slice(2);
  if (!applicationIdArg || emails.length === 0) {
    console.error('Usage: backfill-fix-end-users.ts <applicationId> <email> [email...]');
    process.exit(1);
  }

  await sequelize.authenticate();

  const application = await Application.findByPk(Number(applicationIdArg));
  if (!application) throw new Error(`Application ${applicationIdArg} not found`);
  const targetOrgId = application.organizationId;
  console.log(`Target: application "${application.name}" (org ${targetOrgId})\n`);

  const endUserRole = await Role.findOne({ where: { name: 'user', organizationId: null } });
  if (!endUserRole) throw new Error("System role 'user' is missing — run the seeders first");

  for (const email of emails) {
    const user = await User.findOne({ where: { email } });
    if (!user) {
      console.log(`- ${email}: no such user, skipped`);
      continue;
    }

    // Every non-target-org membership this user has is a solo org the old code invented for them.
    const memberships = await OrganizationMember.findAll({ where: { userId: user.id } });
    const strayOrgIds = memberships.map((m) => m.organizationId).filter((id) => id !== targetOrgId);

    await UserRole.destroy({ where: { userId: user.id } }); // drop the wrongly-granted admin role(s)

    await OrganizationMember.findOrCreate({
      where: { organizationId: targetOrgId, userId: user.id },
      defaults: { organizationId: targetOrgId, userId: user.id, isPrimary: true },
    });
    await UserRole.findOrCreate({
      where: { userId: user.id, roleId: endUserRole.id, organizationId: targetOrgId },
      defaults: { userId: user.id, roleId: endUserRole.id, organizationId: targetOrgId, grantedBy: null },
    });
    await ApplicationUser.findOrCreate({
      where: { applicationId: application.id, userId: user.id },
      defaults: { applicationId: application.id, userId: user.id },
    });

    for (const strayOrgId of strayOrgIds) {
      await OrganizationMember.destroy({ where: { organizationId: strayOrgId, userId: user.id } });
      // Only delete the org if this user was its sole member — never remove a shared tenant.
      const remaining = await OrganizationMember.count({ where: { organizationId: strayOrgId } });
      if (remaining === 0) {
        await Organization.destroy({ where: { id: strayOrgId } });
        console.log(`  removed empty solo organization ${strayOrgId}`);
      }
    }

    // Force a re-auth so the stale admin claims in any live JWT stop being honored.
    await user.update({ permVersion: user.permVersion + 1 });
    console.log(`- ${email}: now an end user of "${application.name}" (role: user)`);
  }

  console.log('\nBackfill complete.');
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
