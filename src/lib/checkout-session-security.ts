import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export const CHECKOUT_METHODS = ['card', 'apple_pay', 'google_pay', 'moncash', 'natcash', 'paypal'] as const;
export type CheckoutMethod = typeof CHECKOUT_METHODS[number];

export function checkoutOrigin(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.origin !== value) {
    throw new Error('INVALID_ORIGIN');
  }
  return url.origin;
}

export function newCheckoutToken() { return randomBytes(32).toString('base64url'); }
export function hashCheckoutToken(token: string) { return createHash('sha256').update(token).digest('hex'); }
export function verifyCheckoutToken(token: string, expected: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token) || !/^[a-f0-9]{64}$/.test(expected)) return false;
  return timingSafeEqual(Buffer.from(hashCheckoutToken(token), 'hex'), Buffer.from(expected, 'hex'));
}

export function checkoutStatus(status: string, expiresAt: string, now = Date.now()) {
  // Never turn a verified financial result into an expiration.
  if (['succeeded', 'failed', 'canceled', 'expired', 'refunded'].includes(status)) return status;
  if (['requires_action', 'processing'].includes(status)) return status;
  return Date.parse(expiresAt) <= now ? 'expired' : 'pending';
}

export function checkoutMethods(requested: readonly string[], enabled: Record<string, boolean>) {
  return [...new Set(requested)].filter((method): method is CheckoutMethod =>
    CHECKOUT_METHODS.includes(method as CheckoutMethod) && enabled[method] === true);
}
