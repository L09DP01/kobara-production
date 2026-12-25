import handler from './.open-next/worker.js';
import { runEmailSchedule } from './workers/email-schedule.mjs';
import { runPaymentSchedule } from './workers/payment-schedule.mjs';

export * from './.open-next/worker.js';

export default {
  ...handler,
  async scheduled(controller, env, ctx) {
    if (controller.cron === '* * * * *') {
      if (!env.CRON_SECRET?.trim()) throw new Error('Log monitor requires CRON_SECRET');
      const logMonitor = (async () => {
        const response = await handler.fetch(new Request('https://kobara.app/api/cron/log-monitor', {
          method: 'POST',
          headers: { Authorization: `Bearer ${env.CRON_SECRET}` },
          redirect: 'manual',
        }), env, ctx);
        await response.body?.cancel();
        if (!response.ok) throw new Error(`Log monitor failed: HTTP ${response.status}`);
      })();
      const payments = runPaymentSchedule(controller, env, ctx, handler.fetch.bind(handler));
      const [logResult, paymentResult] = await Promise.allSettled([logMonitor, payments]);
      if (logResult.status === 'rejected') throw logResult.reason;
      if (paymentResult.status === 'rejected') throw paymentResult.reason;
      return;
    }
    await runEmailSchedule(controller, env, ctx, handler.fetch.bind(handler));
  },
};
