import { getRuntimeEnvironmentValue } from '@/lib/server/runtime-env';

export const dynamic = 'force-dynamic';

/**
 * Verifies recent pending Pay'm payments with Pay'm (every 30 s via the
 * Worker cron). Confirmed payments go through the usual confirmPaymPayment
 * flow (amount check, balance credit, webhooks). Never changes a payment to
 * failed: expiry stays in /api/cron/expire-payments.
 */
export async function POST(request: Request) {
  const secret = getRuntimeEnvironmentValue('CRON_SECRET');
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const { reconcileRecentPendingPaymPayments } = await import('@/lib/server/payments/reconcile-subscriptions');
    return Response.json({ success: true, ...(await reconcileRecentPendingPaymPayments()) });
  } catch (error) {
    console.error(JSON.stringify({
      event: 'paym_recent_reconciliation_failed',
      message: error instanceof Error ? error.message : String(error),
    }));
    return Response.json({ success: false }, { status: 500 });
  }
}
