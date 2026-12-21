import test from 'node:test';
import assert from 'node:assert/strict';
import { chartPaymentRows, confirmed, minorUnits, paymentDay, previousDay, sumConfirmed, formatMinor, reportingRate } from '../src/lib/dashboard-finance.ts';
import { cardFee } from '../src/lib/stripe-checks.ts';

const usd = { environment: 'live', status: 'succeeded', currency: 'USD', amount: '1.20', net_amount: '0.36', paid_at: '2026-12-18T06:00Z', created_at: '2026-12-15T13:00Z' };
const htg = { ...usd, currency: 'HTG', amount: 150, net_amount: '148.05' };

test('reports no rate for an absent or empty denominator', () => {
  assert.equal(reportingRate(0, 0), null);
  assert.equal(reportingRate(null, 12), null);
  assert.equal(reportingRate(35, 512), 35 / 512);
  assert.equal(reportingRate(12, 12 + 4), .75);
});

test('keeps settlement currencies and gross/net distinct and excludes other states and Test', () => {
  const rows = [usd, htg, ...['pending','failed','canceled','expired','refunded'].map(status => ({ ...usd, status })),
    { ...usd, environment: 'test', amount: 900, net_amount: 900 }];
  assert.deepEqual(sumConfirmed(rows, 'live', 'net', '2026-12-18'), { USD: 36, HTG: 14805 });
  assert.deepEqual(sumConfirmed(rows, 'live', 'gross'), { USD: 120, HTG: 15000 });
  assert.deepEqual(sumConfirmed(rows, 'test', 'net'), { USD: 90000, HTG: 0 });
  assert.equal(confirmed({ ...usd, status: 'refunded' }), false);
  assert.match(formatMinor(36, 'USD'), /0,36\sUSD/);
});

test('uses exact cents and does not replace a missing net with gross', () => {
  assert.equal(minorUnits('148.0500'), 14805);
  assert.equal(minorUnits('1.205'), null);
  assert.equal(sumConfirmed([{ ...usd, currency: null }], 'live', 'net'), null);
  assert.equal(sumConfirmed([{ ...usd, net_amount: null }], 'live', 'net'), null);
  assert.deepEqual(sumConfirmed([{ ...usd, net_amount: 0 }], 'live', 'net'), { USD: 0, HTG: 0 });
  assert.equal(120 - cardFee(120), 36);
  assert.equal(120 - cardFee(120, 350, 100), 16);
});

test('reporting day follows Haiti and uses confirmation date', () => {
  assert.equal(paymentDay('2026-12-18T03:00:00Z'), '2026-12-17');
  assert.equal(previousDay('2026-01-01', 1), '2025-12-31');
  assert.deepEqual(sumConfirmed([usd], 'live', 'net', '2026-12-19'), { USD: 0, HTG: 0 });
});

test('chart payload excludes older rows and omits customer data', () => {
  assert.deepEqual(chartPaymentRows([{ ...usd, customers: { name: 'Fixture' } }, {
    ...usd, paid_at: '2026-08-01T14:00:00Z',
  }], '2026-12-18'), [usd]);
});
