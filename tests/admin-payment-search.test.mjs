import test from 'node:test';
import assert from 'node:assert/strict';
import { paymentReferenceSearch } from '../src/lib/admin-payment-search.ts';

test('searches a Kobara reference and provider transaction numbers without querying external_reference', () => {
  const result = paymentReferenceSearch(' KOBMY2HOL3O91TLZRI5X ');
  assert.equal(result.invalid, false);
  assert.match(result.filter, /kobara_reference\.ilike\.%KOBMY2HOL3O91TLZRI5X%/);
  assert.doesNotMatch(result.filter, /external_reference/);
  assert.match(paymentReferenceSearch('261225921638').filter, /metadata->>provider_transaction_id\.eq\.261225921638/);
});

test('UUID searches the payment ID, but other references do not cast to UUID', () => {
  assert.match(paymentReferenceSearch('f6b5c158-c0d8-49fc-8836-551e2dd3e477').filter, /,id\.eq\.f6b5c158-c0d8-49fc-8836-551e2dd3e477$/);
  assert.doesNotMatch(paymentReferenceSearch('261225921638').filter, /,id\.eq\./);
});

test('rejects PostgREST operators and escapes wildcard underscores', () => {
  for (const input of ['abc,or(status.eq.pending)', 'abc%','abc*','abc\\','a'.repeat(256)]) assert.deepEqual(paymentReferenceSearch(input).invalid, true);
  assert.equal(paymentReferenceSearch('   ').filter, '');
  assert.match(paymentReferenceSearch('pi_123').filter, /pi\\_123/);
});
