import { CheckCircle2, XCircle, AlertTriangle } from 'lucide-react';
import { createAdminClient } from '@/utils/supabase/admin';
import { getPaymentProviderConfig } from '@/lib/server/payments/gateway';
import { getNatcashProcessor } from '@/lib/payment-routing';
import { getMaintenanceState } from '@/lib/server/maintenance';
import { isMaintenanceActive } from '@/lib/maintenance-state';
import { requireAdmin } from '@/lib/auth/require-admin';
import { setPlatformMaintenance, setShopifyNavigationHidden } from './maintenance-actions';
import { getShopifyNavigationHidden } from '@/lib/server/shopify-navigation';
import Link from 'next/link';
import { getSystemHealthChecks } from '@/lib/server/system-health';

export const dynamic = 'force-dynamic';

export default async function SystemHealthPage() {
  const adminSession = await requireAdmin();
  const supabase = createAdminClient();
  const [merchantResult, paymentResult, settingsResult, providerConfig, maintenance, serviceChecks, shopifyHidden] = await Promise.all([
    supabase.from('merchants').select('*', { count: 'exact', head: true }),
    supabase.from('payments').select('*', { count: 'exact', head: true }).eq('environment', 'live'),
    supabase.from('system_settings').select('key', { count: 'exact', head: true }),
    getPaymentProviderConfig().catch(() => null),
    getMaintenanceState(),
    getSystemHealthChecks(),
    getShopifyNavigationHidden(),
  ]);
  const maintenanceActive = isMaintenanceActive(maintenance);
  const canManageMaintenance = adminSession.user.role === 'super_admin';
  const maintenanceAction = setPlatformMaintenance.bind(null, !maintenanceActive);
  const turnstileSecretConfigured = Boolean(
    process.env.TURNSTILE_SECRET_KEY ||
    process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY ||
    process.env.TURNSTILE_SECRET
  );

  const checks = [
    { name: 'Base de données', ok: !merchantResult.error && !paymentResult.error, detail: `${merchantResult.count || 0} marchands · ${paymentResult.count || 0} paiements` },
    { name: 'Configuration système', ok: !settingsResult.error, detail: settingsResult.error?.message || 'Accessible' },
    { name: 'Fournisseur de paiement', ok: Boolean(providerConfig), detail: providerConfig ? `Routage chargé · SMS ${getNatcashProcessor(providerConfig) === 'sms_gateway' ? 'actif' : 'inactif'}` : 'Configuration inaccessible' },
    { name: 'Identifiants fournisseur principal', ok: Boolean(process.env.PAYM_API_URL && process.env.PAYM_CLIENT_ID && process.env.PAYM_CLIENT_SECRET), detail: 'Présence vérifiée, valeurs jamais affichées' },
    { name: 'Identifiants fournisseur secondaire', ok: Boolean(process.env.BAZIK_API_URL && process.env.BAZIK_USER_ID && process.env.BAZIK_SECRET_KEY), detail: 'Présence vérifiée, valeurs jamais affichées' },
    { name: 'E-mail transactionnel', ok: Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM_EMAIL), detail: process.env.RESEND_API_KEY ? 'Configuré' : 'Configuration manquante' },
    { name: 'Redis et limitation', ok: Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN), detail: process.env.UPSTASH_REDIS_REST_URL ? 'Configuré' : 'Limitation distribuée inactive' },
    { name: 'Secret des tâches planifiées', ok: Boolean(process.env.CRON_SECRET), detail: process.env.CRON_SECRET ? 'Configuré' : 'Manquant' },
    { name: 'Vérification humaine Turnstile', ok: Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && turnstileSecretConfigured), detail: turnstileSecretConfigured ? 'Clés client et serveur détectées' : 'Secret Turnstile manquant dans Cloudflare' },
  ];

  return <div className="space-y-6">
    <div><h1 className="text-2xl font-bold">SYSTEM HEALTH</h1><p className="text-sm text-slate-500 mt-1">Contrôles réels de configuration et de disponibilité.</p></div>
    <div className="flex flex-wrap gap-4 text-sm text-orange-400"><Link href="/system-core/logs/supabase">Logs Supabase</Link><Link href="/system-core/logs/cloudflare">Logs Cloudflare</Link><Link href="/system-core/logs">Logs application</Link><a href="/system-core/health">Actualiser</a></div>
    <p className="text-sm text-slate-300">{serviceChecks.some(check => check.state === 'error') ? 'État global : dégradé' : maintenanceActive ? 'État global : maintenance' : 'Contrôles exécutés : disponibles'} · {serviceChecks.filter(check => check.state === 'ok').length} contrôles réussis · {serviceChecks.filter(check => check.state === 'error').length} erreurs · {serviceChecks.filter(check => check.state === 'unconfigured' || check.state === 'unchecked').length} services à vérifier</p>
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{serviceChecks.map(check => <div key={check.name} className="border border-slate-800 rounded p-4"><div className={`text-sm font-bold ${check.state === 'ok' ? 'text-emerald-300' : check.state === 'error' ? 'text-red-300' : 'text-amber-300'}`}>{check.name}</div><p className="mt-2 text-xs text-slate-300">{check.detail}</p></div>)}</div>
    <section className="flex flex-wrap items-center justify-between gap-4 rounded border border-slate-700 p-5">
      <div>
        <h2 className="font-bold">Menu Shopify des marchands</h2>
        <p className="mt-2 text-sm text-slate-300">{shopifyHidden === null ? 'Réglage indisponible' : shopifyHidden ? 'Masqué pour tous les marchands' : 'Visible selon les droits du marchand'}</p>
      </div>
      {canManageMaintenance && shopifyHidden !== null && (
        <form action={setShopifyNavigationHidden.bind(null, !shopifyHidden)}>
          <button type="submit" className="rounded border border-orange-500/50 px-4 py-2 text-sm font-bold text-orange-300 hover:bg-orange-500/10">
            {shopifyHidden ? 'Afficher Shopify' : 'Masquer Shopify'}
          </button>
        </form>
      )}
    </section>
    <section className={`border rounded p-5 ${maintenanceActive ? 'border-red-500/50 bg-red-950/20' : 'border-amber-500/40 bg-amber-950/10'}`}>
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <AlertTriangle className={`w-5 h-5 ${maintenanceActive ? 'text-red-400' : 'text-amber-400'}`} />
            <h2 className="font-bold">CONTRÔLE GLOBAL DES SERVICES</h2>
          </div>
          <p className="mt-2 text-sm text-slate-300">{maintenanceActive ? 'Les interfaces clientes et les API marchandes sont suspendues.' : maintenance.message}</p>
          <p className="mt-2 text-xs text-slate-500">Les webhooks fournisseurs, tâches planifiées et accès System Core restent actifs pour préserver la cohérence financière.</p>
        </div>
        <form action={maintenanceAction}>
          <button type="submit" disabled={!canManageMaintenance} className={`min-w-56 px-5 py-3 text-sm font-bold border transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${maintenanceActive ? 'border-emerald-500/40 bg-emerald-600 text-white hover:bg-emerald-500' : 'border-red-500/50 bg-red-600 text-white hover:bg-red-500'}`}>
            {maintenanceActive ? 'RÉACTIVER TOUS LES SERVICES' : 'SUSPENDRE TOUS LES SERVICES'}
          </button>
        </form>
      </div>
      {!canManageMaintenance && <p className="mt-3 text-xs text-slate-500">Action réservée au super administrateur.</p>}
    </section>
    <div className="grid md:grid-cols-2 gap-3">{checks.map(check => <div key={check.name} className={`border rounded p-4 ${check.ok ? 'bg-green-950/10 border-green-900/40' : 'bg-red-950/10 border-red-900/40'}`}><div className="flex items-center gap-2 font-bold text-sm">{check.ok ? <CheckCircle2 className="w-4 h-4 text-green-400"/> : <XCircle className="w-4 h-4 text-red-400"/>}{check.name}</div><p className="text-xs text-slate-500 mt-2">{check.detail}</p></div>)}</div>
    <div className="border border-amber-900/40 bg-amber-950/10 rounded p-4 flex gap-3"><AlertTriangle className="w-5 h-5 text-amber-400 shrink-0"/><div><h2 className="text-sm font-bold text-amber-300">Moteur Risque suspendu</h2><p className="text-xs text-slate-400 mt-1">Le module reste retiré de la navigation jusqu’à ce que ses règles, sa planification et ses dossiers de conformité soient réellement opérationnels.</p></div></div>
    <div className="bg-slate-900 border border-slate-800 rounded p-4"><h2 className="text-sm font-bold mb-3">TÂCHES PLANIFIÉES</h2><p className="text-xs text-slate-300">La présence du secret ne confirme pas l'exécution du scheduler. Vérifiez les invocations scheduled dans les logs Cloudflare.</p></div>
  </div>;
}
