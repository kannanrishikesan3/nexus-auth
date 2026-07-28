import QRCode from 'qrcode';
import { Request } from 'express';
import { MfaSecret } from '@models/mfa-secret.model';
import { MfaRecoveryCode } from '@models/mfa-recovery-code.model';
import { User } from '@models/user.model';
import { generateTotpSecret, totpKeyUri, verifyTotpCode } from '@common/utils/totp';
import { encrypt, decrypt } from '@common/utils/encryption';
import { generateOpaqueToken, sha256Hex } from '@common/utils/tokens';
import { verifyPassword } from '@common/utils/hashing';
import { BadRequestError, UnauthorizedError } from '@common/errors/AppError';
import { recordAudit } from '@middleware/audit-log.middleware';

const RECOVERY_CODE_COUNT = 10;

export class MfaService {
  async startEnrollment(user: User) {
    if (user.mfaEnabled) throw new BadRequestError('MFA is already enabled for this account.');

    const secret = generateTotpSecret();
    await MfaSecret.destroy({ where: { userId: user.id } }); // clear any abandoned prior attempt
    await MfaSecret.create({ userId: user.id, secretEncrypted: encrypt(secret) });

    const otpauthUrl = totpKeyUri(secret, user.email);
    const qrCodeDataUrl = await QRCode.toDataURL(otpauthUrl);
    return { secret, otpauthUrl, qrCodeDataUrl };
  }

  async confirmEnrollment(user: User, code: string, req: Request): Promise<string[]> {
    const pending = await MfaSecret.findOne({ where: { userId: user.id } });
    if (!pending) throw new BadRequestError('No MFA enrollment in progress. Start enrollment first.');

    const ok = verifyTotpCode(decrypt(pending.secretEncrypted.toString()), code);
    if (!ok) throw new UnauthorizedError('Invalid verification code.');

    await pending.update({ confirmedAt: new Date() });
    await user.update({ mfaEnabled: true });

    const codes = await this.generateRecoveryCodes(user.id);
    await recordAudit({ req, action: 'mfa.enabled', targetType: 'user', targetId: user.id });
    return codes;
  }

  async disable(user: User, password: string, req: Request): Promise<void> {
    if (!user.passwordHash || !(await verifyPassword(user.passwordHash, password))) {
      throw new UnauthorizedError('Incorrect password.');
    }
    await MfaSecret.destroy({ where: { userId: user.id } });
    await MfaRecoveryCode.destroy({ where: { userId: user.id } });
    await user.update({ mfaEnabled: false });
    await recordAudit({ req, action: 'mfa.disabled', targetType: 'user', targetId: user.id });
  }

  async regenerateRecoveryCodes(user: User, req: Request): Promise<string[]> {
    if (!user.mfaEnabled) throw new BadRequestError('MFA is not enabled for this account.');
    const codes = await this.generateRecoveryCodes(user.id);
    await recordAudit({ req, action: 'mfa.recovery_codes_regenerated', targetType: 'user', targetId: user.id });
    return codes;
  }

  async remainingRecoveryCodeCount(userId: number): Promise<number> {
    return MfaRecoveryCode.count({ where: { userId, usedAt: null } });
  }

  /** Consumes one recovery code as an MFA-bypass at login — returns true if it was valid and unused. */
  async consumeRecoveryCode(userId: number, code: string): Promise<boolean> {
    const hash = sha256Hex(code);
    const row = await MfaRecoveryCode.findOne({ where: { userId, codeHash: hash, usedAt: null } });
    if (!row) return false;
    await row.update({ usedAt: new Date() });
    return true;
  }

  private async generateRecoveryCodes(userId: number): Promise<string[]> {
    await MfaRecoveryCode.destroy({ where: { userId } });
    const plainCodes = Array.from({ length: RECOVERY_CODE_COUNT }, () => generateOpaqueToken(5).slice(0, 10));
    await MfaRecoveryCode.bulkCreate(plainCodes.map((code) => ({ userId, codeHash: sha256Hex(code) })));
    return plainCodes;
  }
}

export const mfaService = new MfaService();
