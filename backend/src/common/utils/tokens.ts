import crypto from 'crypto';

/** Opaque, high-entropy token for refresh tokens / email tokens / password reset tokens / API keys. */
export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function generateNumericCode(digits = 6): string {
  const max = 10 ** digits;
  return crypto.randomInt(0, max).toString().padStart(digits, '0');
}

export function generateUuid(): string {
  return crypto.randomUUID();
}
