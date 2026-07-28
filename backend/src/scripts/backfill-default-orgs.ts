import { Op } from 'sequelize';
import { sequelize } from '@config/database';
import { User } from '@models/user.model';
import { OrganizationMember } from '@models/organization-member.model';
import { authRepository } from '@modules/auth/auth.repository';

/**
 * One-off backfill for accounts created before self-registration started auto-creating a home
 * organization. Run once with: npx ts-node -r tsconfig-paths/register src/scripts/backfill-default-orgs.ts
 */
async function main() {
  await sequelize.authenticate();

  const memberships = await OrganizationMember.findAll({ attributes: ['userId'] });
  const alreadyMemberIds = new Set(memberships.map((m) => m.userId));

  const orphans = await User.findAll({ where: { id: { [Op.notIn]: [...alreadyMemberIds, 0] } } });

  for (const user of orphans) {
    const org = await authRepository.createDefaultOrganizationForUser(user);
    // eslint-disable-next-line no-console
    console.log(`created "${org.name}" (${org.slug}) for ${user.email}`);
  }

  // eslint-disable-next-line no-console
  console.log(`done — backfilled ${orphans.length} user(s).`);
  process.exit(0);
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});
