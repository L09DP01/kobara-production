import Link from "next/link";
import { Download } from "lucide-react";
import { getCurrentUserAndMerchant } from "@/utils/supabase/auth-helper";
import { CurrencyTotalsView } from "@/components/dashboard/currency-totals";
import { chartPaymentRows, confirmed, currencies, formatMinor, paymentDay, previousDay, reportingRate, sumConfirmed } from "@/lib/dashboard-finance";
import { getPaymentMethodDisplay } from "@/lib/payment-method-display";
import { readReportingPayments, readRequestConversion } from "@/lib/server/dashboard-finance";
import { isReviewAccount } from "@/lib/review-account";
import DashboardChartWrapper from "./DashboardChartWrapper";

export default async function AnalyticsPage() {
  const { merchant, supabase } = await getCurrentUserAndMerchant();
  const environment = isReviewAccount(merchant) ? 'test' : 'live';
  const day = paymentDay(new Date());
  const first = previousDay(day, 29);
  const [payments, conversion] = await Promise.all([
    readReportingPayments(supabase, merchant.id, environment),
    readRequestConversion(supabase, merchant.id, environment),
  ]);
  const rate = reportingRate(conversion.confirmed, conversion.total);
  const recent = payments?.filter(payment => confirmed(payment) && paymentDay(payment.paid_at ?? payment.created_at) >= first);
  const methods = new Map<string, number>();
  const byCustomer = new Map<string, { name: string; payments: NonNullable<typeof recent> }>();
  for (const payment of recent ?? []) {
    const method = getPaymentMethodDisplay(payment.payment_method, payment.provider);
    methods.set(method, (methods.get(method) ?? 0) + 1);
    if (payment.customer_id) {
      const customer = Array.isArray(payment.customers) ? payment.customers[0] : payment.customers;
      const entry = byCustomer.get(payment.customer_id) ?? { name: customer?.name || 'Client sans nom', payments: [] };
      entry.payments.push(payment);
      byCustomer.set(payment.customer_id, entry);
    }
  }
  const customers = new Set(recent?.map(payment => payment.customer_id).filter(Boolean));
  const card = 'min-w-0 rounded-lg border border-[#27364B] bg-[#111C2C] p-4 sm:p-5';
  return <div className="mx-auto w-full min-w-0 max-w-[1440px] space-y-6">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold text-white">Analyses</h1>
        <p className="mt-1 text-sm text-slate-400">Paiements confirmés · {environment === 'live' ? 'Production' : 'Test'}</p>
      </div>
      <Link href="/dashboard/statements" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/10 px-3 text-sm text-white">
        <Download size={16} /> Relevés et exports
      </Link>
    </header>
    {payments === null && <p role="alert" className="text-sm text-slate-300">Les analyses n’ont pas pu être chargées. Actualisez la page.</p>}
    <section aria-label="Synthèse des 30 derniers jours" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <article className={card}><h2 className="text-sm text-slate-400">Volume brut · 30 j</h2><CurrencyTotalsView totals={recent ? sumConfirmed(recent, environment, 'gross') : null} /></article>
      <article className={card}><h2 className="text-sm text-slate-400">Encaissé net · 30 j</h2><CurrencyTotalsView totals={recent ? sumConfirmed(recent, environment, 'net') : null} /></article>
      <article className={card}><h2 className="text-sm text-slate-400">Paiements validés · 30 j</h2><p className="mt-2 font-bold text-white">{recent?.length ?? 'Indisponible'}</p></article>
      <article className={card}><h2 className="text-sm text-slate-400">Clients identifiés · 30 j</h2><p className="mt-2 font-bold text-white">{recent ? customers.size : 'Indisponible'}</p></article>
    </section>
    <section className={card} aria-label="Conversion des demandes">
      <h2 className="text-sm text-slate-400">Conversion des demandes · Cumul</h2>
      <p className="mt-2 font-bold text-white">{rate === null ? (conversion.total === 0 ? 'Aucune demande' : 'Indisponible') : new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 1 }).format(rate)}</p>
      {conversion.total != null && conversion.confirmed != null && <p className="text-xs text-slate-400">{conversion.confirmed} validées sur {conversion.total} créées, tous statuts confondus.</p>}
    </section>
    <DashboardChartWrapper payments={chartPaymentRows(payments, day)} environment={environment} day={day} />
    <section className={card}>
      <h2 className="font-bold text-white">Paiements par moyen · 30 j</h2>
      {recent && methods.size > 0 ? <dl className="mt-3 divide-y divide-white/10">
        {[...methods.entries()].sort((a, b) => b[1] - a[1]).map(([name, count]) =>
          <div key={name} className="flex justify-between gap-3 py-2 text-sm"><dt className="min-w-0 break-words text-slate-300">{name}</dt><dd className="shrink-0 text-white">{count} ({(100 * count / recent.length).toFixed(1)} %)</dd></div>)}
      </dl> : <p className="mt-2 text-sm text-slate-400">{recent ? 'Aucun paiement confirmé.' : 'Répartition indisponible.'}</p>}
    </section>
    <section className={card}>
      <h2 className="font-bold text-white">Top clients par volume brut · 30 j</h2>
      {recent && byCustomer.size > 0 ? <div className="mt-3 grid gap-4 sm:grid-cols-2">
        {currencies.map(currency => {
          const ranked = [...byCustomer.entries()].flatMap(([id, entry]) => {
            const totals = sumConfirmed(entry.payments, environment, 'gross');
            return totals && totals[currency] > 0 ? [{ id, name: entry.name, cents: totals[currency] }] : [];
          }).sort((a, b) => b.cents - a.cents).slice(0, 5);
          return <div key={currency} className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-400">{currency}</h3>
            {ranked.length ? <ol className="mt-1 divide-y divide-white/10">{ranked.map(client =>
              <li key={client.id} className="flex justify-between gap-2 py-2 text-sm"><span className="min-w-0 break-words">{client.name}</span><span className="text-right">{formatMinor(client.cents, currency)}</span></li>)}</ol> :
              <p className="mt-1 text-sm text-slate-400">Aucun client dans cette devise.</p>}
          </div>;
        })}
      </div> : <p className="mt-2 text-sm text-slate-400">{recent ? 'Aucun client identifié.' : 'Classement indisponible.'}</p>}
    </section>
  </div>;
}
