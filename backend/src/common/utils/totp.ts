import { authenticator } from 'otplib';

export function generateTotpSecret(): string {
  return authenticator.generateSecret();
}

export function verifyTotpCode(secret: string, code: string): boolean {
  return authenticator.check(code, secret);
}

export function totpKeyUri(secret: string, email: string): string {
  return authenticator.keyuri(email, 'Nexus Identity', secret);
}
