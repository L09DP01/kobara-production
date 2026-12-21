import type { getCurrentUserAndMerchant } from '@/utils/supabase/auth-helper';
import type { CurrencyTotals, FinancePayment } from '@/lib/dashboard-finance';
import { createAdminClient } from '@/utils/supabase/admin';

type DashboardClient = Awaited<ReturnType<typeof getCurrentUserAndMerchant>>['supabase'];
export async function readRequestConversion(db: DashboardClient, merchant: string, environment: string) {
  const query = () => db.from('payments').select('id', { count: 'exact', head: true })
    .eq('merchant_id', merchant).eq('environment', environment);
  const [total, confirmed] = await Promise.all([query(), query().in('status', ['succeeded','completed','refunded'])]);
  return { total: total.error ? null : total.count, confirmed: confirmed.error ? null : confirmed.count };
}
export type ReportingPayment = FinancePayment & {
  customer_id?: string | null; payment_method?: string | null; provider?: string | null;
  customers?: { name?: string | null } | { name?: string | null }[] | null;
};

export async function readReportingPayments(db: DashboardClient, merchant: string, environment: string): Promise<ReportingPayment[] | null> {
  const rows: ReportingPayment[] = [];
  const size = 500;
  for (let offset = 0; ; offset += size) {
    const { data, error } = await db.from('payments')
      .select('id,amount,net_amount,currency,status,environment,paid_at,created_at,customer_id,payment_method,provider,customers(name)')
      .eq('merchant_id', merchant).eq('environment', environment)
      .in('status', ['succeeded', 'completed', 'refunded'])
      .order('id').range(offset, offset + size - 1);
    if (error || !data) return null;
    rows.push(...data);
    if (data.length < size) return rows;
  }
}

export async function readStripeRefundTotals(merchant: string, environment: string): Promise<CurrencyTotals | null> {
  const db = createAdminClient();
  const seen = new Set<string>();
  let cents = 0;
  const size = 500;
  for (let offset = 0; ; offset += size) {
    const { data, error } = await db.from('stripe_adjustments')
      .select('payment_id,refunded_minor,payments!inner(merchant_id,currency,environment)')
      .eq('environment', environment).eq('payments.environment', environment)
      .eq('payments.merchant_id', merchant).eq('payments.currency', 'USD')
      .order('payment_id').order('revision', { ascending: false }).range(offset, offset + size - 1);
    if (error || !data) return null;
    for (const adjustment of data) {
      if (seen.has(adjustment.payment_id)) continue;
      seen.add(adjustment.payment_id);
      const amount = Number(adjustment.refunded_minor);
      if (!Number.isSafeInteger(amount) || amount < 0 || !Number.isSafeInteger(cents + amount)) return null;
      cents += amount;
    }
    if (data.length < size) return { HTG: 0, USD: cents };
  }
}
