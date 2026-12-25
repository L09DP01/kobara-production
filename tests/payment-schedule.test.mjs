import test from 'node:test';
import assert from 'node:assert/strict';
import { runPaymentSchedule, PAYMENT_PASS_INTERVAL_MS } from '../workers/payment-schedule.mjs';

const event = { cron: '* * * * *' };
const env = { CRON_SECRET: 'test-only-placeholder' };
const logger = { info() {}, error() {} };

test('two Pay\'m passes 30 s apart with expiry once per minute', async () => {
  const calls = [];
  const sleeps = [];
  await runPaymentSchedule(event, env, {}, async (request) => {
    assert.equal(request.headers.get('authorization'), `Bearer ${env.CRON_SECRET}`);
    calls.push(`${request.method} ${new URL(request.url).pathname}`);
    return new Response('{}');
  }, { logger, sleep: async (ms) => { sleeps.push(ms); } });
  assert.equal(PAYMENT_PASS_INTERVAL_MS, 30_000);
  assert.deepEqual(sleeps, [30_000]);
  assert.deepEqual(calls, [
    'POST /api/cron/paym-reconcile',
    'GET /api/cron/expire-payments',
    'POST /api/cron/paym-reconcile',
  ]);
});

test('missing secret or wrong schedule fails before dispatch', async () => {
  const dispatch = () => assert.fail('Must not dispatch');
  for (const secret of [undefined, '', '  ']) {
    await assert.rejects(runPaymentSchedule(event, { CRON_SECRET: secret }, {}, dispatch, { logger }), /CRON_SECRET/);
  }
  await assert.rejects(runPaymentSchedule({ cron: '17 * * * *' }, env, {}, dispatch, { logger }), /Unexpected/);
});

test('a failed job does not skip the others and is reported without details', async () => {
  const calls = [];
  const logs = [];
  const sink = { info: (l) => logs.push(l), error: (l) => logs.push(l) };
  await assert.rejects(runPaymentSchedule(event, env, {}, async (request) => {
    calls.push(request.url);
    return new Response('secret-detail', { status: calls.length === 1 ? 500 : 200 });
  }, { logger: sink, sleep: async () => {} }), /failed/);
  assert.equal(calls.length, 3);
  assert.ok(logs.every((l) => !l.includes('secret-detail')));
});
