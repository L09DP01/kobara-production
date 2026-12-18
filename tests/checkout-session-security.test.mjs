import test from 'node:test';
import assert from 'node:assert/strict';
import { checkoutOrigin, newCheckoutToken, hashCheckoutToken, verifyCheckoutToken, checkoutMethods, checkoutStatus } from '../src/lib/checkout-session-security.ts';

test('session tokens are random, hashed and verified without accepting malformed values', () => {
  const a = newCheckoutToken(), b = newCheckoutToken();
  assert.notEqual(a, b);
  assert.equal(verifyCheckoutToken(a, hashCheckoutToken(a)), true);
  assert.equal(verifyCheckoutToken(b, hashCheckoutToken(a)), false);
  assert.equal(verifyCheckoutToken('', hashCheckoutToken(a)), false);
  assert.equal(verifyCheckoutToken(a, 'invalid'), false);
});
test('origins must be exact HTTPS origins without credentials, paths or wildcards', () => {
  assert.equal(checkoutOrigin('https://shop.example'), 'https://shop.example');
  for (const value of ['http://shop.example','https://user:pass@shop.example','https://shop.example/path','https://shop.example/','null','*']) {
    assert.throws(() => checkoutOrigin(value));
  }
});
test('only independently authorized payment methods survive filtering', () => {
  assert.deepEqual(checkoutMethods(['natcash','moncash','natcash','card','unknown'], {natcash:true,moncash:false,card:true}), ['natcash','card']);
});
test('expiration never overwrites verified financial results or processing', () => {
  const expired = new Date(0).toISOString();
  assert.equal(checkoutStatus('pending', expired), 'expired');
  for (const value of ['succeeded','failed','refunded','processing','requires_action']) assert.equal(checkoutStatus(value, expired), value);
  assert.equal(checkoutStatus('pending','2099-01-01T00:00:00Z'), 'pending');
});
