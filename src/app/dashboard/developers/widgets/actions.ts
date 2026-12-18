'use server';
import {getCurrentUserAndMerchant} from '@/utils/supabase/auth-helper';
import {createAdminClient} from '@/utils/supabase/admin';
import {stripeMode} from '@/lib/server/payments/stripe';
import {getMerchantPaymentMethodState} from '@/lib/server/payments/merchant-payment-methods';
import {widgetSchema} from '@/lib/widget-configuration';
import {revalidatePath} from 'next/cache';

export async function saveWidget(input:unknown){
  const {merchant,userRole}=await getCurrentUserAndMerchant();
  if(userRole!=='owner')return {error:'Accès réservé au propriétaire.'};
  const parsed=widgetSchema.safeParse(input),environment=stripeMode();
  if(!parsed.success||!environment)return {error:'Configuration invalide.'};
  const {enabled}=await getMerchantPaymentMethodState(merchant.id);
  if(parsed.data.methods.some(method=>!enabled[method]))return {error:'Un moyen sélectionné n’est pas autorisé pour votre compte.'};
  const {id,...value}=parsed.data;
  const db=createAdminClient();
  const query=id?db.from('kobara_payment_widgets').update(value).eq('id',id).eq('merchant_id',merchant.id).eq('environment',environment):
    db.from('kobara_payment_widgets').insert({...value,merchant_id:merchant.id,environment});
  const {error}=await query.select('id').single();
  if(error)return {error:'Enregistrement impossible. Vérifiez la migration et réessayez.'};
  revalidatePath('/dashboard/developers/widgets');return {ok:true};
}
