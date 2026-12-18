import { createHash, randomInt, timingSafeEqual } from 'node:crypto';

export const MAX_CODE_ATTEMPTS = 5;
export const PICKUP_CODE_TTL_MINUTES = 60;
export const DELIVERY_OTP_TTL_MINUTES = 180;

export function generateNumericCode(digits: 4 | 6 = 6): string {
  const min = 10 ** (digits - 1);
  const max = 10 ** digits;
  return String(randomInt(min, max));
}

export function hashDeliveryCode(code: string, deliveryId: string): string {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY || 'lifelink-local-salt';
  return createHash('sha256')
    .update(`${deliveryId}:${code.trim()}:${secret}`)
    .digest('hex');
}

export function verifyDeliveryCodeHash(
  candidateCode: string,
  deliveryId: string,
  storedHash: string | null | undefined
): boolean {
  if (!storedHash) return false;
  const candidateHash = hashDeliveryCode(candidateCode, deliveryId);
  const a = Buffer.from(candidateHash, 'hex');
  const b = Buffer.from(storedHash, 'hex');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
