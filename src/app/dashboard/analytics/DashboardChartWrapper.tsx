"use client";

import { useState } from "react";
import { confirmed, currencies, formatMinor, paymentDay, previousDay, sumConfirmed, type DashboardCurrency, type FinancePayment } from "@/lib/dashboard-finance";
import RevenueChart from "./RevenueChart";

export default function DashboardChartWrapper({ payments, environment, day }: {
  payments: FinancePayment[] | null; environment: string; day: string;
}) {
  const [period, setPeriod] = useState<7 | 30 | 90>(30);
  const [currency, setCurrency] = useState<DashboardCurrency>('HTG');
  const [metric, setMetric] = useState<'gross' | 'net'>('net');
  const first = previousDay(day, period - 1);
  const buckets = new Map<string, FinancePayment[]>();
  for (const payment of payments ?? []) {
    if (payment.currency !== currency || payment.environment !== environment || !confirmed(payment)) continue;
    const date = paymentDay(payment.paid_at ?? payment.created_at);
    if (date < first || date > day) continue;
    const bucket = buckets.get(date) ?? [];
    bucket.push(payment);
    buckets.set(date, bucket);
  }
  const points = Array.from({ length: period }, (_, index) => {
    const date = previousDay(day, period - index - 1);
    return { date, cents: sumConfirmed(buckets.get(date) ?? [], environment, metric)?.[currency] ?? null };
  });
  const total = points.reduce((sum, point) => sum + (point.cents ?? 0), 0);
  const ready = payments !== null && Number.isSafeInteger(total) && points.every(point => point.cents !== null);
  const button = (selected: boolean) => `min-h-9 rounded-md px-2 text-xs font-semibold focus-visible:outline focus-visible:outline-2 ${selected ? 'bg-orange-500 text-white' : 'text-slate-400 hover:text-white'}`;
  return <section className="min-w-0 rounded-lg border border-[#27364B] bg-[#111C2C] p-4 sm:p-5">
    <h2 className="text-base font-bold text-white">Flux financier</h2>
    <p className="mt-1 text-sm text-slate-400">{ready ? formatMinor(total, currency) : `Montants indisponibles · ${currency}`}</p>
    <div className="my-4 flex flex-wrap gap-2">
      <div role="group" aria-label="Période" className="flex rounded-lg border border-[#2B3A51] p-1">
        {([7, 30, 90] as const).map(days => <button key={days} type="button" aria-pressed={days === period} onClick={() => setPeriod(days)} className={button(days === period)}>{days} j</button>)}
      </div>
      <div role="group" aria-label="Devise" className="flex rounded-lg border border-[#2B3A51] p-1">
        {currencies.map(item => <button key={item} type="button" aria-pressed={item === currency} onClick={() => setCurrency(item)} className={button(item === currency)}>{item}</button>)}
      </div>
      <div role="group" aria-label="Indicateur" className="flex rounded-lg border border-[#2B3A51] p-1">
        <button type="button" aria-pressed={metric === 'gross'} onClick={() => setMetric('gross')} className={button(metric === 'gross')}>Volume brut</button>
        <button type="button" aria-pressed={metric === 'net'} onClick={() => setMetric('net')} className={button(metric === 'net')}>Encaissé net</button>
      </div>
    </div>
    {ready && !buckets.size && <p className="py-4 text-sm text-slate-400">Aucun paiement confirmé en {currency} sur cette période.</p>}
    {ready && buckets.size > 0 && <div className="h-60 min-w-0 sm:h-72 lg:h-[340px]">
      <RevenueChart currency={currency} metric={metric} data={points.map(({ date, cents }) => ({
        date: new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(date)),
        revenue: cents! / 100,
      }))} />
    </div>}
  </section>;
}
