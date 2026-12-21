export const dynamic = "force-dynamic";

import type { LucideIcon } from "lucide-react";
import {
  Activity, ArrowRight, CalendarDays, CheckCircle2, Clock3, Code2,
  CreditCard, Plus, ShieldCheck, TrendingUp, WalletCards, Webhook, XCircle,
} from "lucide-react";
import Link from "next/link";
import { getCurrentUserAndMerchant } from "@/utils/supabase/auth-helper";
import { PayPalService } from "@/lib/server/payments/paypal";
import UsdAccountSection from "@/components/dashboard/UsdAccountSection";
import DashboardChartWrapper from "./analytics/DashboardChartWrapper";
import { getMerchantFundsAvailability } from "@/lib/server/withdrawals/funds-availability";
import { getPaymentMethodDisplay } from "@/lib/payment-method-display";
import { getMerchantSetupGuide } from "@/lib/server/onboarding/merchant-setup";
import { SetupGuide } from "@/components/dashboard/setup-guide";
import { chartPaymentRows, formatMinor, minorUnits, paymentDay, reportingRate, sumConfirmed, type CurrencyTotals } from "@/lib/dashboard-finance";
import { readReportingPayments, readRequestConversion, type ReportingPayment } from "@/lib/server/dashboard-finance";
import { CurrencyTotalsView } from "@/components/dashboard/currency-totals";
import { isReviewAccount } from "@/lib/review-account";

interface DashboardPayment {
  id: string;
  amount: number | string;
  net_amount?: number | string | null;
  currency?: string | null;
  status: string;
  payment_method?: string | null;
  provider?: string | null;
  metadata?: { sender_business_name?: string | null } | null;
  created_at: string;
  customers?: { name?: string | null; email?: string | null } | null;
}

interface DashboardStats {
  recentPayments: DashboardPayment[] | null;
  succeededPayments: ReportingPayment[] | null;
  totalEncaisse: CurrencyTotals | null;
  monthlyRevenue: CurrencyTotals | null;
}

const panelClass = "rounded-lg border border-[#27364B] bg-[#111C2C] shadow-[0_12px_32px_rgba(0,0,0,0.12)]";

function MetricCard({ icon: Icon, label, value, currency, caption, tone = "blue" }: { icon: LucideIcon; label: string; value: string; currency?: string; caption: string; tone?: "blue" | "orange" | "green" }) {
  const toneClass = {
    blue: "bg-blue-500/12 text-blue-400",
    orange: "bg-orange-500/12 text-orange-400",
    green: "bg-emerald-500/12 text-emerald-400",
  }[tone];

  return (
    <article className={`${panelClass} min-w-0 p-3 transition-colors duration-150 hover:border-[#34465F] sm:p-4`}>
      <div className="flex flex-col items-start gap-1 sm:flex-row sm:justify-between sm:gap-4">
        <p className="order-last text-sm font-semibold text-slate-400 sm:order-none">{label}</p>
        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg sm:h-9 sm:w-9 ${toneClass}`}>
          <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-2 break-words text-lg font-bold tabular-nums text-white sm:text-xl">
        {value} {currency && <span className="text-xs font-semibold text-slate-500">{currency}</span>}
      </p>
      <p className="mt-1 text-xs font-medium text-slate-400">{caption}</p>
    </article>
  );
}

function TechnicalCard({ title, icon: Icon, metrics, note }: { title: string; icon: LucideIcon; metrics: Array<{ label: string; value: string | number; tone?: string }>; note?: string }) {
  return (
    <article className={`${panelClass} min-w-0 p-3 sm:p-4`}>
      <header className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-white">{title}</h2>
        </div>
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/5 text-slate-400"><Icon className="h-[18px] w-[18px]" /></span>
      </header>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {metrics.map((metric) => (
          <div key={metric.label} className="min-w-0">
            <dt className="text-[10px] font-bold uppercase text-slate-500">{metric.label}</dt>
            <dd className={`mt-2 text-xl font-bold ${metric.tone || "text-white"}`}>{metric.value}</dd>
          </div>
        ))}
      </dl>
      {note && <p className="mt-2 text-xs text-slate-400">{note}</p>}
      {title === 'Webhooks' && <Link href="/dashboard/webhooks" className="mt-2 inline-flex min-h-9 items-center gap-1 text-sm font-semibold text-orange-300">Journaux webhook <ArrowRight size={14} /></Link>}
    </article>
  );
}

export default async function DashboardPage() {
  const { merchant, supabase, userRole } = await getCurrentUserAndMerchant();
  const setupGuide = await getMerchantSetupGuide(merchant);

  if (!setupGuide.kycApproved) {
    return (
      <>
        <section>
          <p className="text-xs font-bold uppercase text-orange-400">Configuration du compte</p>
          <h1 className="mt-2 text-2xl font-bold text-white sm:text-[28px]">Bienvenue, {merchant.business_name}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-400">
            Terminez les étapes accessibles ci-dessous. Les fonctions de paiement seront débloquées après la validation KYC.
          </p>
        </section>
        {userRole === 'owner' && <SetupGuide guide={setupGuide} />}
      </>
    );
  }

  const environment = isReviewAccount(merchant) ? 'test' : 'live';
  const [usdAccount, htgFunds, usdFunds] = await Promise.all([
    PayPalService.getMerchantUsdAccountState(merchant),
    getMerchantFundsAvailability(merchant.id, environment, 'HTG'),
    getMerchantFundsAvailability(merchant.id, environment, 'USD'),
  ]);
  const balance = (amount: number, currency: 'HTG' | 'USD') => {
    const cents = minorUnits(amount);
    return cents === null ? 'Indisponible' : formatMinor(cents, currency);
  };

  const { data: recentPayments, error: recentError } = await supabase
    .from("payments")
    .select("*, customers(name, email)")
    .eq("merchant_id", merchant.id)
    .eq("environment", environment)
    .order("created_at", { ascending: false })
    .limit(5);

  const succeededPayments = await readReportingPayments(supabase, merchant.id, environment);

  const totalEncaisse = succeededPayments && sumConfirmed(succeededPayments, environment, 'net');
  const { total: totalCount, confirmed: successCount } = await readRequestConversion(supabase, merchant.id, environment);
  const successRate = reportingRate(successCount, totalCount);

  const now = new Date();
  const day = paymentDay(now);
  const monthlyRevenue = succeededPayments && sumConfirmed(succeededPayments, environment, 'net', day.slice(0, 7) + '-01');
  const since = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const events = () => supabase.from("webhook_events").select('id', { count: 'exact', head: true })
    .eq('merchant_id', merchant.id).eq('environment', environment).gte('created_at', since).lte('created_at', now.toISOString());
  const [eventTotal, delivered, failed, pendingEvents] = await Promise.all([
    events(), events().in('delivery_status', ['success','delivered']), events().eq('delivery_status', 'failed'), events().eq('delivery_status', 'pending'),
  ]);
  const terminal = delivered.count != null && failed.count != null ? delivered.count + failed.count : null;
  const deliveryRate = reportingRate(delivered.count, terminal);
  const percent = (value: number | null) => value === null ? 'N/D' : new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 1 }).format(value);
  const stats: DashboardStats = { recentPayments, succeededPayments, totalEncaisse, monthlyRevenue };
  const monthLabel = now.toLocaleDateString("fr-FR", { month: "long" });

  return (
    <>
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className={`min-w-0 ${environment === 'live' ? 'absolute sm:static' : ''}`}>
          <div className={`mb-2 items-center gap-2 text-xs font-semibold text-slate-400 ${environment === 'live' ? 'hidden sm:flex' : 'flex'}`}>
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            {environment === 'live' ? 'Production' : 'Test'}
          </div>
          <h1 className="sr-only truncate text-2xl font-bold text-white sm:not-sr-only sm:text-[28px]">{merchant.business_name}</h1>
          <p className="mt-1 hidden text-sm text-slate-400 sm:block">Pilotez vos encaissements et surveillez la santé de votre intégration.</p>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <div className="hidden h-10 items-center gap-2 rounded-lg border border-[#27364B] bg-[#111C2C] px-3 text-xs font-semibold text-slate-300 md:flex">
            <CalendarDays className="h-4 w-4 text-slate-500" />
            {now.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })}
          </div>
          <Link href="/dashboard/payment-links/create" className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-orange-500 px-3 text-center text-sm font-bold text-white transition-colors duration-150 hover:bg-orange-600 sm:min-h-10 sm:flex-none sm:px-4">
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" /><span>Créer un lien<span className="sm:hidden"> de paiement</span></span>
          </Link>
        </div>
      </section>

      {userRole === 'owner' && <SetupGuide guide={setupGuide} />}

      <section aria-labelledby="financial-overview">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="financial-overview" className="text-sm font-bold text-white">Vue financière</h2>
          <span className="text-xs text-slate-500">Montants nets</span>
        </div>
        <div className={`grid grid-cols-1 gap-2 min-[360px]:grid-cols-2 sm:gap-3 ${usdAccount.status !== "hidden" ? "lg:grid-cols-3" : ""}`}>
          <article className={`${panelClass} min-w-0 p-3 max-sm:col-span-full sm:p-4`}>
            <h3 className="flex items-center justify-between gap-2 font-bold text-white sm:justify-start sm:text-sm sm:font-semibold sm:text-slate-400">
              <CreditCard size={18} className="order-last shrink-0 text-blue-400 sm:order-none" aria-hidden="true" />
              <span>Total encaissé<span className="hidden sm:inline"> net</span></span>
            </h3>
            <div className="hidden sm:block"><CurrencyTotalsView totals={stats.totalEncaisse} /></div>
            <div className="sm:hidden">
              {stats.totalEncaisse ? <dl className="mt-2 grid grid-cols-2 gap-3">
                {(['HTG', 'USD'] as const).map(currency => <div key={currency} className="min-w-0">
                  <dt className="text-sm text-slate-400">{currency}</dt>
                  <dd className="mt-1 text-xl font-bold tabular-nums text-white [overflow-wrap:anywhere]">
                    {stats.totalEncaisse![currency] === 0 ? <span aria-label="Zéro">—</span> : new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(stats.totalEncaisse![currency] / 100)}
                  </dd>
                </div>)}
              </dl> : <CurrencyTotalsView totals={null} />}
              <p className="mt-2 text-xs text-slate-400">Cumul des paiements validés par devise</p>
            </div>
          </article>
          <MetricCard icon={WalletCards} label="Solde HTG" value={htgFunds.verified ? balance(htgFunds.totalBalance, 'HTG') : 'Indisponible'} caption={htgFunds.verified ? `${balance(htgFunds.withdrawableBalance, 'HTG')} retirable · ${balance(htgFunds.pendingReleaseBalance, 'HTG')} à libérer` : 'Disponibilité non vérifiée'} tone="orange" />
          <UsdAccountSection isEligible={usdAccount.isEnabled} hasUsdAccount={usdAccount.hasAccount} availableBalanceUsd={usdAccount.isActive && usdFunds.verified ? usdFunds.totalBalance : null} withdrawableBalanceUsd={usdAccount.isActive && usdFunds.verified ? usdFunds.withdrawableBalance : null} canWithdraw={environment === 'live' && userRole === 'owner'} />
        </div>
      </section>

      <section aria-label="Indicateurs de performance" className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2 sm:gap-3">
        <article className={`${panelClass} flex min-w-0 items-start justify-between gap-2 p-3 sm:p-4`}>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-400">Conversion des demandes</p>
            <p className="mt-2 text-lg font-bold text-white">{totalCount === 0 ? 'Aucune demande' : percent(successRate)}</p>
            {totalCount != null && successCount != null && <p className="mt-1 text-xs text-slate-500">{successCount} validées sur {totalCount} créées, tous statuts confondus</p>}
          </div>
          <span className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-blue-500/12 text-blue-400 sm:flex"><ShieldCheck className="h-5 w-5" /></span>
        </article>
        <article className={`${panelClass} flex min-w-0 items-start justify-between gap-2 p-3 sm:p-4`}>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-400">Revenu du mois</p>
            <CurrencyTotalsView totals={stats.monthlyRevenue} />
            <p className="mt-1 text-xs capitalize text-slate-500">Depuis le 1er {monthLabel}</p>
          </div>
          <span className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-400 sm:flex"><TrendingUp className="h-5 w-5" /></span>
        </article>
      </section>

      <section className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.75fr)_minmax(340px,0.75fr)]">
        <div className="min-w-0"><DashboardChartWrapper payments={chartPaymentRows(stats.succeededPayments, day)} environment={environment} day={day} /></div>
        <article className={`${panelClass} min-w-0 p-5`}>
          <header className="mb-4 flex items-center justify-between">
            <div><h2 className="text-base font-bold text-white">Derniers paiements</h2><p className="mt-1 text-xs text-slate-400">5 plus récents · Montants bruts</p></div>
            <Link href="/dashboard/payments" className="flex min-h-10 items-center gap-1 px-2 text-xs font-bold text-orange-400 transition-colors duration-150 hover:text-orange-300">Voir tout <ArrowRight className="h-4 w-4" /></Link>
          </header>
          <div className="divide-y divide-[#27364B]">
            {recentError ? <p role="status" className="py-3 text-sm text-slate-400">Paiements indisponibles. Actualisez la page.</p> : stats.recentPayments && stats.recentPayments.length > 0 ? stats.recentPayments.map((payment) => {
              const succeeded = ["succeeded", "completed"].includes(payment.status);
              const pending = payment.status === "pending";
              const StatusIcon = succeeded ? CheckCircle2 : pending ? Clock3 : XCircle;
              const statusLabel = succeeded ? "Réussi" : ({ pending: 'En attente', failed: 'Échoué', canceled: 'Annulé', cancelled: 'Annulé', expired: 'Expiré', refunded: 'Remboursé', processing: 'En traitement' } as Record<string, string>)[payment.status] ?? 'Statut inconnu';
              const statusColor = succeeded ? "text-emerald-400" : pending ? "text-amber-400" : "text-red-400";
              return (
                <Link key={payment.id} href={`/dashboard/payments/${payment.id}`} className="flex min-h-12 items-center justify-between gap-2 rounded-sm py-2 focus-visible:outline focus-visible:outline-orange-400">
                  <div className="flex min-w-0 items-center gap-3">
                    <StatusIcon className={`h-5 w-5 shrink-0 ${statusColor}`} />
                    <div className="min-w-0"><p className="truncate text-sm font-semibold text-white">{payment.customers?.name || payment.metadata?.sender_business_name || getPaymentMethodDisplay(payment.payment_method, payment.provider)}</p><p className="mt-1 text-xs text-slate-500">{new Date(payment.created_at).toLocaleDateString("fr-FR", { day: "2-digit", month: "short" })} · {new Date(payment.created_at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</p></div>
                  </div>
                  <div className="min-w-0 max-w-[55%] break-words text-right"><p className="text-sm font-bold text-white">{payment.currency === 'HTG' || payment.currency === 'USD' ? balance(Number(payment.amount), payment.currency) : 'Devise inconnue'}</p><p className={`mt-1 text-[10px] font-bold uppercase ${statusColor}`}>{statusLabel}</p></div>
                </Link>
              );
            }) : <div className="flex min-h-48 flex-col items-center justify-center text-center"><Activity className="h-7 w-7 text-slate-600" /><p className="mt-3 text-sm font-semibold text-slate-400">Aucun paiement récent</p><p className="mt-1 text-xs text-slate-600">Les nouvelles transactions apparaîtront ici.</p></div>}
          </div>
        </article>
      </section>

      <section aria-labelledby="technical-health">
        <div className="mb-3"><h2 id="technical-health" className="text-sm font-bold text-white">Santé technique</h2><p className="mt-1 text-xs text-slate-500">État des intégrations sur les dernières 24 heures</p></div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <TechnicalCard title="Activité API" icon={Code2} metrics={['Requêtes','Réussies','Échouées','Taux'].map(label => ({label,value:'N/D'}))} note="Télémétrie des requêtes indisponible." />
          <TechnicalCard title="Webhooks" icon={Webhook} metrics={[{ label: "Événements", value: eventTotal.count ?? 'N/D' }, { label: "Livrés", value: delivered.count ?? 'N/D', tone: "text-emerald-400" }, { label: "Échoués", value: failed.count ?? 'N/D' }, { label: "En attente", value: pendingEvents.count ?? 'N/D' }, { label: "Taux de livraison", value: percent(deliveryRate) }]} note="Taux : livrés ÷ (livrés + échoués). Les livraisons en attente sont exclues." />
        </div>
      </section>
    </>
  );
}
