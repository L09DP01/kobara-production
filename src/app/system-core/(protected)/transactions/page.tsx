import { createAdminClient } from "@/utils/supabase/admin";
import { Search, ArrowDownLeft, ArrowUpRight, Pencil } from "lucide-react";
import Link from "next/link";
import { formatHaitiDateTime } from '@/lib/haiti-time';
import { requireAdmin } from '@/lib/auth/require-admin';
import { paymentReferenceSearch } from '@/lib/admin-payment-search';

export default async function AdminTransactionsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; page?: string }> }) {
  await requireAdmin();
  const supabase = createAdminClient();
  const params = await searchParams;
  const { input: q, invalid, filter } = paymentReferenceSearch(params.q);
  const status = ['pending', 'succeeded', 'failed', 'expired', 'refunded', 'canceled'].includes(String(params.status)) ? String(params.status) : '';
  const requestedPage = Number(params.page || 1);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 && requestedPage <= 100000 ? requestedPage : 1;
  const pageSize = 50;

  let query = supabase
    .from('payments')
    .select(`
      *,
      merchants ( business_name )
    `, { count: 'exact' })
    .eq('environment', 'live')
    .order('created_at', { ascending: false })
    .range((page - 1) * pageSize, page * pageSize - 1);
  if (filter) query = query.or(filter);
  if (status) query = query.eq('status', status);
  const { data: payments, count, error } = invalid ? { data: null, count: 0, error: null } : await query;
  if (error) console.error('[System Core] Transaction search failed', { code: error.code });
  const totalPages = Math.max(1, Math.ceil((count || 0) / pageSize));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <h1 className="text-2xl font-bold tracking-tight">Transactions</h1>
        <form method="get" className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap">
          <select aria-label="Filtrer les transactions par statut" name="status" defaultValue={status} className="w-full bg-slate-900 border border-slate-700 rounded-md px-3 py-2 text-sm text-slate-300 sm:w-auto">
            <option value="">Tous statuts</option>
            <option value="pending">En attente</option>
            <option value="succeeded">Réussi</option>
            <option value="failed">Échoué</option>
            <option value="expired">Expiré</option>
            <option value="refunded">Remboursé</option>
            <option value="canceled">Annulé</option>
          </select>
          <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input 
            name="q"
            type="text" 
            defaultValue={q}
            placeholder="Référence Kobara ou fournisseur"
            maxLength={255}
            aria-label="Rechercher une transaction par référence"
            className="w-full bg-slate-900 border border-slate-700 rounded-md pl-9 pr-4 py-2 text-sm focus:outline-none focus:border-red-500 transition-colors text-slate-200"
          />
          </div>
          <button type="submit" className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500"><Search className="h-4 w-4" /> Rechercher</button>
          {(q || status) && <Link href="/system-core/transactions" className="inline-flex min-h-10 items-center justify-center rounded-md border border-slate-700 px-3 text-sm text-slate-300">Réinitialiser</Link>}
        </form>
      </div>
      {invalid && <p role="alert" className="rounded border border-amber-500/30 p-3 text-sm text-amber-300">Saisissez une référence valide (lettres, chiffres, tirets ou traits de soulignement).</p>}
      {error && <p role="alert" className="rounded border border-red-500/30 p-3 text-sm text-red-300">Impossible de consulter les transactions. Veuillez réessayer.</p>}
      
      <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900 shadow-xl">
        <table className="min-w-[780px] w-full text-left text-sm whitespace-nowrap">
          <thead className="bg-slate-950/50 border-b border-slate-800 text-slate-400">
            <tr>
              <th className="px-6 py-4 font-semibold tracking-wider text-xs">RÉFÉRENCE KOBARA</th>
              <th className="px-6 py-4 font-semibold tracking-wider text-xs">MERCHANT</th>
              <th className="px-6 py-4 font-semibold tracking-wider text-xs">MONTANT</th>
              <th className="px-6 py-4 font-semibold tracking-wider text-xs">STATUS</th>
              <th className="px-6 py-4 font-semibold tracking-wider text-xs">TIMESTAMP</th>
              <th className="px-4 py-4 font-semibold tracking-wider text-xs text-right">ACTION</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {payments?.map((p) => (
              <tr key={p.id} className="hover:bg-slate-800/30 transition-colors group">
                <td className="px-6 py-4">
                  <Link href={`/system-core/transactions/${p.id}`} className="font-mono text-slate-200 hover:text-red-400">{p.kobara_reference || p.id}</Link>
                  <div className="text-[10px] text-slate-500 font-mono mt-1">{p.metadata?.provider_transaction_id || p.bazik_transaction_id || p.bazik_order_id || p.paypal_order_id || p.stripe_intent_id || '—'}</div>
                  <div className="text-[10px] text-slate-400 mt-1">{p.payment_method || p.provider}</div>
                </td>
                <td className="px-6 py-4">
                  <div className="font-semibold text-slate-300">{p.merchants?.business_name || 'Unknown'}</div>
                </td>
                <td className="px-6 py-4">
                  <div className="flex items-center gap-2">
                    {p.status === 'succeeded' ? (
                      <ArrowDownLeft className="w-4 h-4 text-green-500" />
                    ) : (
                      <ArrowUpRight className="w-4 h-4 text-red-500" />
                    )}
                    <span className="font-bold text-slate-200">{p.amount} {p.currency}</span>
                  </div>
                  <div className="text-[10px] text-slate-500 mt-1">FEE: {p.fee_amount}</div>
                </td>
                <td className="px-6 py-4">
                  <span className={`px-2 py-1 rounded text-[10px] font-bold tracking-wider ${
                    p.status === 'succeeded' ? 'bg-green-500/10 text-green-500 border border-green-500/20' :
                    p.status === 'pending' ? 'bg-amber-500/10 text-amber-500 border border-amber-500/20' :
                    'bg-red-500/10 text-red-500 border border-red-500/20'
                  }`}>
                    {p.status.toUpperCase()}
                  </span>
                </td>
                <td className="px-6 py-4 text-slate-400 font-mono text-xs">
                  {formatHaitiDateTime(p.created_at)}
                </td>
                <td className="px-4 py-4 text-right">
                  {p.status === 'pending' ? (
                    <Link
                      href={`/system-core/transactions/${p.id}?edit=1`}
                      aria-label={`Corriger le paiement ${p.id}`}
                      title="Corriger ce paiement en attente"
                      className="inline-flex h-9 w-9 items-center justify-center rounded border border-amber-500/30 text-amber-400 transition-colors hover:bg-amber-500/10 hover:text-amber-300"
                    >
                      <Pencil className="h-4 w-4" />
                    </Link>
                  ) : null}
                </td>
              </tr>
            ))}
            {!invalid && !error && (!payments || payments.length === 0) && (
              <tr>
                <td colSpan={6} className="px-6 py-12 text-center text-slate-500">
                  <div className="flex flex-col items-center gap-2">
                    <Search className="w-6 h-6 opacity-20" />
                    <p>Aucune transaction trouvée.</p>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>{error || invalid ? 'Résultats indisponibles' : `${count || 0} transactions`}</span>
        <div className="flex gap-2">
          {page > 1 && <Link className="px-3 py-1.5 border border-slate-700 rounded text-slate-300" href={`/system-core/transactions?q=${encodeURIComponent(q)}&status=${status}&page=${page - 1}`}>Précédent</Link>}
          <span className="px-3 py-1.5">{page}/{totalPages}</span>
          {page < totalPages && <Link className="px-3 py-1.5 border border-slate-700 rounded text-slate-300" href={`/system-core/transactions?q=${encodeURIComponent(q)}&status=${status}&page=${page + 1}`}>Suivant</Link>}
        </div>
      </div>
    </div>
  );
}
