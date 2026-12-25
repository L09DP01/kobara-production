// Pay'm payment follow-up, driven by the Worker's every-minute cron trigger.
// Cloudflare cron triggers cannot fire more often than once a minute, so each
// invocation runs a second verification pass 30 seconds later.
export const PAYMENT_PASS_INTERVAL_MS = 30_000;

const sleepFor = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function call(dispatch, env, ctx, path, method, logger) {
  try {
    const response = await dispatch(new Request(`https://kobara.app${path}`, {
      method,
      headers: { Authorization: `Bearer ${env.CRON_SECRET}` },
      redirect: 'manual',
    }), env, ctx);
    await response.body?.cancel();
    logger.info(JSON.stringify({ event: 'payment_schedule', path, status: response.status }));
    return response.ok;
  } catch {
    // Never log provider responses, payment details or credentials.
    logger.error(JSON.stringify({ event: 'payment_schedule_failed', path }));
    return false;
  }
}

export async function runPaymentSchedule(controller, env, ctx, dispatch, options = {}) {
  const logger = options.logger ?? console;
  const sleep = options.sleep ?? sleepFor;
  if (controller.cron !== '* * * * *') throw new Error('Unexpected payment schedule');
  if (typeof env.CRON_SECRET !== 'string' || !env.CRON_SECRET.trim()) {
    throw new Error('Payment schedule requires CRON_SECRET');
  }

  const results = [];
  // Pass 1: recent pending payments (< 24 h).
  results.push(await call(dispatch, env, ctx, '/api/cron/paym-reconcile', 'POST', logger));
  // Once a minute: last check with Pay'm, then expire payments pending > 24 h.
  results.push(await call(dispatch, env, ctx, '/api/cron/expire-payments', 'GET', logger));
  // Pass 2, 30 seconds after the start of this invocation's first pass.
  await sleep(PAYMENT_PASS_INTERVAL_MS);
  results.push(await call(dispatch, env, ctx, '/api/cron/paym-reconcile', 'POST', logger));

  if (results.includes(false)) {
    throw new Error('One or more payment schedule jobs failed; inspect Worker logs');
  }
}
