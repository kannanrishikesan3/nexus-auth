import { BadRequestError } from '@common/errors/AppError';
import { getEffectivePasswordPolicy } from './session-policy';

/**
 * Enforces the ORGANIZATION's password policy wherever a password is chosen.
 *
 * This existed only as a published value before: the Password Policies page saved minLength /
 * requireUpper / requireNumber / requireSymbol, /policy handed them to integrating products, and
 * integrating products enforced them — while Nexus's own register, reset and change-password
 * endpoints applied a hardcoded 12-character minimum and nothing else.
 *
 * That is the wrong way round. A tenant who requires 16 characters and a symbol would have watched
 * their own admins set 12-character alphanumeric passwords in the Nexus console, with the policy
 * page reporting the stricter rule the whole time. A rule enforced on customers but not on the
 * platform that publishes it isn't a policy.
 */
export async function assertPasswordMeetsPolicy(password: string, organizationId: number | null): Promise<void> {
  const policy = await getEffectivePasswordPolicy(organizationId);
  const problems: string[] = [];

  if (password.length < policy.minLength) problems.push(`be at least ${policy.minLength} characters long`);
  if (policy.requireUpper && !/[A-Z]/.test(password)) problems.push('contain an uppercase letter');
  if (policy.requireNumber && !/[0-9]/.test(password)) problems.push('contain a number');
  if (policy.requireSymbol && !/[^A-Za-z0-9]/.test(password)) problems.push('contain a symbol');

  if (problems.length) {
    // Every unmet rule at once: revealing them one at a time turns choosing a password into a
    // guessing game, and users respond by picking something weaker that happens to pass.
    throw new BadRequestError(`Your password must ${problems.join(', ')}.`);
  }
}
