import {stripeClient,connectStatus} from '@/lib/server/payments/stripe'
import {getRuntimeEnvironmentValue as env} from '@/lib/server/runtime-env'
import {createAdminClient} from '@/utils/supabase/admin'
import Stripe from 'stripe'

export async function POST(req:Request){
  const secret=env('STRIPE_CONNECT_WEBHOOK_SECRET')
  if(!secret.startsWith('whsec_')||secret===env('STRIPE_WEBHOOK_SECRET'))return new Response(null,{status:503})
  const {stripe,mode}=stripeClient()
  let event:Stripe.Event
  try{
    event=await stripe.webhooks.constructEventAsync(await req.text(),req.headers.get('stripe-signature')||'',secret,300,Stripe.createSubtleCryptoProvider())
  }catch{return new Response(null,{status:400})}
  if(!event.account||event.livemode!==(mode==='live'))return new Response(null,{status:400})
  if(event.type!=='account.updated')return new Response(null,{status:204})
  if(event.account!==event.data.object.id)return new Response(null,{status:400})
  const table=createAdminClient().from('kobara_card_accounts')
  const {data,error}=await table.select('*').eq('environment',mode).eq('profile->>account',event.account).maybeSingle()
  if(error)return new Response(null,{status:503})
  if(data&&data.profile.mode==='connect'&&!data.profile.disconnected){
    // Read current capabilities instead of trusting webhook delivery order.
    const status=connectStatus(await stripe.accounts.retrieve(event.account))
    if(Object.entries(status).some(([k,v])=>JSON.stringify(data.profile[k])!==JSON.stringify(v))){
      const saved=await table.update({profile:{...data.profile,...status},revision:data.revision+1})
        .eq('merchant_id',data.merchant_id).eq('environment',mode).eq('revision',data.revision).select('revision').single()
      if(saved.error)return new Response(null,{status:503})
    }
  }
  return new Response(null,{status:204})
}
