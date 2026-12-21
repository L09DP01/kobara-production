export const currencies = ['HTG', 'USD'] as const;
export type DashboardCurrency = typeof currencies[number];
export type CurrencyTotals = Record<DashboardCurrency, number>;
export type FinancePayment = {
  currency?: string | null;
  environment: string;
  status: string;
  amount: string | number;
  net_amount?: string | number | null;
  paid_at?: string | null;
  created_at: string;
};

const haitiDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Port-au-Prince', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function paymentDay(date: string | Date) {
  return haitiDate.format(new Date(date));
}

export function previousDay(day: string, days: number) {
  const date = new Date(day + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

export function minorUnits(value: string | number | null | undefined) {
  const parts = /^(\d+)(?:\.(\d{1,2})0*)?$/.exec(String(value));
  if (!parts) return null;
  const cents = BigInt(parts[1]) * BigInt(100) + BigInt((parts[2] ?? '').padEnd(2, '0'));
  return cents <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(cents) : null;
}

export function confirmed(payment: FinancePayment) {
  return ['succeeded', 'completed'].includes(payment.status);
}

export function sumConfirmed(payments: readonly FinancePayment[], environment: string, metric: 'gross' | 'net', firstDay?: string): CurrencyTotals | null {
  const totals = { HTG: 0, USD: 0 };
  for (const payment of payments) {
    if (payment.environment !== environment || !confirmed(payment)) continue;
    if (firstDay && paymentDay(payment.paid_at ?? payment.created_at) < firstDay) continue;
    const currency = payment.currency;
    if (currency !== 'HTG' && currency !== 'USD') return null;
    const amount = minorUnits(metric === 'net' ? payment.net_amount : payment.amount);
    if (amount === null || !Number.isSafeInteger(totals[currency] + amount)) return null;
    totals[currency] += amount;
  }
  return totals;
}

export function formatMinor(amount: number, currency: DashboardCurrency) {
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency, currencyDisplay: 'code' }).format(amount / 100);
}

export function reportingRate(numerator: number | null, denominator: number | null) {
  return numerator === null || denominator === null || denominator <= 0 || numerator > denominator
    ? null : numerator / denominator;
}

export function chartPaymentRows(payments: FinancePayment[] | null, day: string): FinancePayment[] | null {
  if (!payments) return null;
  const first = previousDay(day, 89);
  return payments.filter(payment => {
    const date = paymentDay(payment.paid_at ?? payment.created_at);
    return confirmed(payment) && date >= first && date <= day;
  }).map(({ currency, environment, status, amount, net_amount, paid_at, created_at }) =>
    ({ currency, environment, status, amount, net_amount, paid_at, created_at }));
}
