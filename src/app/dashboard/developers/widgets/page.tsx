import Link from 'next/link';
import {getCurrentUserAndMerchant} from '@/utils/supabase/auth-helper';
import {createAdminClient} from '@/utils/supabase/admin';
import {stripeMode} from '@/lib/server/payments/stripe';
import {getMerchantPaymentMethodState} from '@/lib/server/payments/merchant-payment-methods';
import {WidgetEditor} from './widget-editor';

export default async function WidgetsPage(){
  const {merchant}=await getCurrentUserAndMerchant();
  const mode=stripeMode();
  const [{data,error},{enabled}]=await Promise.all([
    createAdminClient().from('kobara_payment_widgets').select('id,name,methods,appearance,active')
      .eq('merchant_id',merchant.id).eq('environment',mode||'test').order('created_at'),
    getMerchantPaymentMethodState(merchant.id)
  ]);
  return <main className="mx-auto max-w-5xl space-y-6 p-6 text-white">
    <Link href="/dashboard/developers" className="text-orange-400">Développeurs</Link>
    <h1 className="text-2xl font-bold">Widgets de paiement</h1>
    <Link href="/dashboard/settings" className="text-orange-400 underline">Configurer les moyens de paiement et les domaines autorisés</Link>
    {error&&<p role="alert">Les widgets sont indisponibles. Vérifiez la migration.</p>}
    <WidgetEditor widgets={data||[]} enabled={enabled}/>
  </main>;
}
