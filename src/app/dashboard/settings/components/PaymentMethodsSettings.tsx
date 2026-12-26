'use client';

import { useState } from 'react';
import { CardSetup } from './CardSetup';
import * as Switch from '@radix-ui/react-switch';
import { CreditCard, Landmark, Smartphone, WalletCards } from 'lucide-react';
import { updatePaymentMethodSetting, updateMerchantCheckoutRate } from '../actions';
import { validCheckoutRate } from '@/lib/checkout-exchange';
import type { MerchantPaymentMethod, MerchantPaymentMethodState } from '@/lib/server/payments/merchant-payment-methods';

const METHODS: Array<{
  id: MerchantPaymentMethod;
  name: string;
  description: string;
  icon: typeof CreditCard;
}> = [
  { id: 'moncash', name: 'MonCash', description: 'Paiements mobiles en gourdes', icon: Smartphone },
  { id: 'natcash', name: 'NatCash', description: 'Paiements mobiles en gourdes', icon: Smartphone },
  { id: 'card', name: 'Cartes de débit et de crédit', description: 'Paiement par carte bancaire', icon: CreditCard },
  { id: 'paypal', name: 'PayPal', description: 'Paiements depuis un compte PayPal', icon: Landmark },
  { id: 'apple_pay', name: 'Apple Pay', description: 'Paiement rapide sur appareils compatibles', icon: WalletCards },
  { id: 'google_pay', name: 'Google Pay', description: 'Paiement rapide sur appareils compatibles', icon: WalletCards },
];

export function PaymentMethodsSettings({ initialState }: { initialState: MerchantPaymentMethodState }) {
  const [state, setState] = useState(initialState);
  const [pendingMethod, setPendingMethod] = useState<MerchantPaymentMethod | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);

  async function toggle(method: MerchantPaymentMethod) {
    const nextValue = !state.configured[method];
    setPendingMethod(method);
    setError(null);
    setIsUpdating(true);
    try {
      const result = await updatePaymentMethodSetting(method, nextValue);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setState(previous => ({ ...result.state, checkoutExchange: previous.checkoutExchange }));
    } catch {
      setError('Impossible de modifier ce moyen de paiement. Réessayez dans quelques instants.');
    } finally {
      setPendingMethod(null);
      setIsUpdating(false);
    }
  }

  return (
    <section className="overflow-hidden rounded-lg border border-white/10 bg-white/[0.04]">
      <div className="border-b border-white/10 px-5 py-5 sm:px-6">
        <h2 className="text-lg font-bold text-white">Moyens de paiement</h2>
        <p className="mt-1 text-sm text-slate-400">Choisissez les options proposées à vos clients sur les liens de paiement et le checkout.</p>
      </div>

      <CardSetup />
      {initialState.checkoutExchange && <CheckoutRateSettings initial={initialState.checkoutExchange} />}
      {state.marketplacePending && <p role="status" className="mx-5 mb-4 text-sm text-amber-300">
        Autorisation Stripe Marketplace en attente côté Kobara. Vos choix seront enregistrés. Les moyens sélectionnés apparaîtront automatiquement au checkout après activation en production.
      </p>}
      {error && <div role="alert" className="mx-5 mt-5 rounded-lg border border-red-500/25 bg-red-500/10 p-3 text-sm text-red-300 sm:mx-6">{error}</div>}

      <div className="divide-y divide-white/10">
        {[{title:'Carte bancaire',methods:['card','apple_pay','google_pay']},{title:'Autres moyens de paiement',methods:['paypal','moncash','natcash']}].map(group=><fieldset key={group.title} className="py-3">
          <legend className="px-5 pt-4 text-sm font-bold text-white sm:px-6">{group.title}</legend>
        {group.methods.filter(id => id !== 'paypal' || state.paypalConfigured !== false).map(id=>METHODS.find(method=>method.id===id)!).map((method) => {
          const Icon = method.icon;
          const eligible = state.eligible[method.id];
          const pending = state.marketplacePending && ['card', 'apple_pay', 'google_pay'].includes(method.id);
          const checked = pending ? state.configured[method.id] : state.enabled[method.id];
          const updating = isUpdating && pendingMethod === method.id;
          return (
            <div key={method.id} className="grid min-h-16 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 px-4 py-2.5 sm:gap-3 sm:px-6">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#0F1626] text-slate-300">
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-bold text-white">{method.name}</h3>
                  {!eligible && <span className="rounded bg-white/5 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-400">{pending ? 'En attente' : 'Configuration requise'}</span>}
                </div>
                <p className="mt-0.5 text-xs text-slate-400">{method.description}</p>
              </div>
              <Switch.Root
                checked={checked}
                aria-label={`${checked ? 'Désactiver' : 'Activer'} ${method.name}`}
                disabled={(!eligible && !pending) || updating}
                onCheckedChange={() => void toggle(method.id)}
                className="group grid size-11 shrink-0 place-items-center rounded-lg focus-visible:ring-2 focus-visible:ring-orange-400 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span aria-hidden="true" className="relative block h-6 w-11 rounded-full border border-white/10 bg-slate-700 transition-colors group-data-[state=checked]:border-emerald-400/40 group-data-[state=checked]:bg-emerald-500">
                  <Switch.Thumb className="absolute left-0.5 top-0.5 block size-[18px] rounded-full bg-white shadow-sm transition-transform data-[state=checked]:translate-x-5" />
                </span>
              </Switch.Root>
            </div>
          );
        })}</fieldset>)}
      </div>
      <div className="border-t border-white/10 px-5 py-5 sm:px-6">
        <p className="text-xs text-slate-400">MonCash et NatCash sont activés par défaut. Les autres moyens restent optionnels.</p>
      </div>
    </section>
  );
}

function CheckoutRateSettings({ initial }: { initial: NonNullable<MerchantPaymentMethodState['checkoutExchange']> }) {
  const [custom, setCustom] = useState(initial.customRate !== null);
  const [value, setValue] = useState(String(initial.customRate ?? initial.defaultRate));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const rate = Number(value);
  return <form className="space-y-3 border-t border-white/10 p-4 sm:p-6" onSubmit={async event => {
    event.preventDefault();
    if (busy || custom && !validCheckoutRate(rate)) return;
    setBusy(true); setMessage('');
    try {
      const result = await updateMerchantCheckoutRate(custom ? rate : null);
      setFailed(!result.ok); setMessage(result.ok ? 'Taux enregistré pour les nouveaux paiements.' : result.error);
    } catch { setFailed(true); setMessage('Enregistrement indisponible. Réessayez.'); }
    finally { setBusy(false); }
  }}>
    <h3 className="font-bold text-white">Taux de conversion HTG / USD</h3>
    <p className="text-sm text-slate-400">Carte, Apple Pay, Google Pay et PayPal. Les paiements en cours conservent leur taux.</p>
    <fieldset disabled={busy} className="grid gap-2">
      <label className="flex items-center gap-2 text-sm"><input type="radio" name="checkoutRate" checked={!custom} onChange={() => { setCustom(false); setMessage(''); }} /> Taux Kobara · 1 USD = {initial.defaultRate.toLocaleString('fr-FR')} HTG</label>
      <label className="flex items-center gap-2 text-sm"><input type="radio" name="checkoutRate" checked={custom} onChange={() => { setCustom(true); setMessage(''); }} /> Taux personnalisé</label>
      {custom && <label className="grid gap-1 text-sm text-slate-300">HTG pour 1 USD
        <input type="number" min="1" max="1000" step="0.0001" required value={value} onChange={event => { setValue(event.target.value); setMessage(''); }} className="w-full max-w-xs rounded-lg border border-white/10 bg-[#0F1626] p-2 text-white" />
      </label>}
    </fieldset>
    <p className="text-xs text-slate-400">MonCash, NatCash et les taux de retrait ne sont pas modifiés.</p>
    <button disabled={busy || custom && !validCheckoutRate(rate)} className="min-h-11 rounded-lg bg-orange-500 px-4 text-sm font-bold text-white disabled:opacity-40">{busy ? 'Enregistrement…' : 'Enregistrer le taux'}</button>
    {message && <p role={failed ? 'alert' : 'status'} className={failed ? 'text-sm text-red-300' : 'text-sm text-emerald-300'}>{message}</p>}
  </form>;
}
