import { getCurrentUserAndMerchant } from "@/utils/supabase/auth-helper";
import { DevelopersClient } from "./developers-client";
import { getMerchantSubscriptionEntitlement } from '@/lib/server/plans';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';

export default async function DevelopersPage() {
  const { merchant, supabase } = await getCurrentUserAndMerchant();
  const merchantId = merchant.id;
  const subscriptionAccess = await getMerchantSubscriptionEntitlement(merchantId);
  const effectivePlan = subscriptionAccess.plan;

  // Get API keys (prefix only — full key never stored in plain text)
  const { data: apiKeys, error: keysError } = await supabase
    .from('api_keys')
    .select('prefix, environment')
    .eq('merchant_id', merchantId)
    .order('created_at', { ascending: false });

  let livePublicKey = 'kobara_pk_live_...';

  if (apiKeys) {
    const liveKey = apiKeys.find(k => k.environment === 'live');
    if (liveKey) livePublicKey = liveKey.prefix + '...';
  }

  // Get webhook status
  const { data: webhooks, error: webhookError } = await supabase
    .from('webhook_endpoints')
    .select('url, status')
    .eq('merchant_id', merchantId)
    .eq('environment', 'live')
    .eq('status', 'active')
    .limit(1);

  const webhook = webhooks && webhooks.length > 0
    ? { configured: true, url: webhooks[0].url }
    : { configured: false, url: null };

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const startOfDay = today.toISOString();
  const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1).toISOString();

  // Get API calls today (using audit_logs as proxy)
  const { count: apiCallsToday } = await supabase
    .from('audit_logs')
    .select('*', { count: 'exact', head: true })
    .eq('merchant_id', merchantId)
    .gte('created_at', startOfDay);

  // Get payments this month
  const { count: paymentsThisMonth } = await supabase
    .from('payments')
    .select('*', { count: 'exact', head: true })
    .eq('merchant_id', merchantId)
    .eq('environment', 'live')
    .gte('created_at', startOfMonth);

  const usage = {
    apiCallsToday: apiCallsToday || 0,
    paymentsThisMonth: paymentsThisMonth || 0,
    planLimit: effectivePlan?.monthly_payment_limit ?? 1000
  };

  let planName = "Free";
  if (effectivePlan?.name) planName = effectivePlan.name;

  const subscription = {
    plan: planName,
    status: subscriptionAccess.entitlement.isGracePeriod
      ? 'Délai de grâce'
      : subscriptionAccess.entitlement.isExpired
        ? 'Expiré - Plan gratuit'
        : 'Actif'
  };

  return (
    <>
    <section aria-labelledby="integration-options" className="min-w-0 space-y-3">
      <h2 id="integration-options" className="text-lg font-bold text-white">Parcours d’intégration</h2>
      <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {[
          ['Checkout hébergé · kobara', 'https://docs.kobara.app/docs/payments'],
          ['Paiement carte intégré · card', 'https://docs.kobara.app/docs/payment-sdk'],
          ['Widget JavaScript', '/dashboard/developers/widgets'],
          ['Bouton carte personnalisé', 'https://docs.kobara.app/docs/payment-sdk#intégration-sans-widget'],
          ['Liens de paiement', '/dashboard/payment-links'],
          ['Clés API', '/dashboard/api-keys'],
          ['Configurer les webhooks', '/dashboard/webhooks'],
          ['Documentation développeur', 'https://docs.kobara.app/docs/quickstart'],
        ].map(([label, href]) => <li key={label} className="min-w-0">
          <Link href={href} className="flex min-h-11 items-center justify-between gap-2 rounded-lg border border-white/10 px-3 py-2 text-sm text-white hover:border-orange-500">
            <span>{label}</span><ArrowUpRight className="shrink-0 text-orange-400" size={16} />
          </Link>
        </li>)}
      </ul>
    </section>
    {(keysError || webhookError) && <p role="alert" className="text-sm text-slate-300">Certaines données d’intégration sont indisponibles. Actualisez la page.</p>}
    <DevelopersClient
      merchant={merchant}
      livePublicKey={livePublicKey}
      webhook={webhook}
      usage={usage}
      subscription={subscription}
    />
    </>
  );
}
