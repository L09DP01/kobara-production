'use server'
import {getCurrentUserAndMerchant} from '@/utils/supabase/auth-helper'
import {createAdminClient} from '@/utils/supabase/admin'
import {requireAdmin} from '@/lib/auth/require-admin'
import {createPaymReference} from '@/lib/payment-routing'
import {getMerchantPaymentMethodState} from '@/lib/server/payments/merchant-payment-methods'
import {headers} from 'next/headers'
import {cardAccount,stripeClient,stripeMode} from '@/lib/server/payments/stripe'
import {profile,step,submit,approve,terms,version} from '@/lib/card-consent.mjs'

async function persist(id:string,mode:string,revision:number|undefined,p:Record<string,unknown>){
  const table=createAdminClient().from('kobara_card_accounts')
  const query=revision===undefined?table.insert({merchant_id:id,environment:mode,profile:p}):
    table.update({profile:p,revision:revision+1}).eq('merchant_id',id).eq('environment',mode).eq('revision',revision)
  const {error}=await query.select('revision').single()
  if(error)throw Error('Actualisez la page avant de poursuivre.')
}
export async function configureCards(action:string='state',data:Record<string,unknown>={}){
  if(!stripeMode())return null
  const {merchant,user,userRole}=await getCurrentUserAndMerchant()
  if(userRole!=='owner')return null
  const id=merchant.id
  const current=await cardAccount(id).catch(()=>null)
  if(!current)return null
  const {mode,country,revision}=current
  const p=current.p??profile(country)
  let url=''
  try{
    if(action==='test'){
      if(mode!=='test'||stripeClient().mode!=='test')throw Error()
      const {enabled}=await getMerchantPaymentMethodState(id)
      if(!enabled.card&&!enabled.apple_pay&&!enabled.google_pay)return {error:'Activez la carte ou un portefeuille dans les moyens de paiement.'}
      const {data:payment,error}=await createAdminClient().from('payments').insert({
        merchant_id:id,environment:'test',amount:10,currency:'USD',fee_amount:1.15,net_amount:8.85,
        provider:'carte',payment_method:'carte',status:'pending',kobara_reference:createPaymReference('KOB'),
        expires_at:new Date(Date.now()+600000).toISOString(),metadata:{stripe_dashboard_test:true}
      }).select('id').single()
      if(error||!payment)throw Error()
      const host=(await headers()).get('host')||''
      url=(/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)?'/pay':'https://pay.kobara.app')+'/checkout/'+payment.id
    }else if(action==='start'||action==='read')step(p,{...data,action})
    else if(action==='submit'){
      if(typeof data.shop!=='string'||data.shop.length>500||typeof data.activity!=='string'||data.activity.length>1500)throw Error()
      submit(p,data)
      p.owner=user.id
    }else if(action==='connect'){
      if(country!=='US'||p.status!=='pending'||p.mode!=='connect')throw Error()
      const {stripe}=stripeClient()
      p.account??=(await stripe.accounts.create({type:'standard',country:'US'},{idempotencyKey:'kobara-onboard-'+mode+'-'+id})).id
      const account=await stripe.accounts.retrieve(p.account)
      p.ready=account.country==='US' && account.charges_enabled && account.payouts_enabled && account.capabilities?.transfers==='active'
      if(!p.ready){
        const back='https://dashboard.kobara.app/settings'
        url=(await stripe.accountLinks.create({account:p.account,type:'account_onboarding',refresh_url:back,return_url:back})).url
      }
    }else if(action!=='state')throw Error()
    if(action!=='state'&&action!=='test')await persist(id,mode,revision,p)
    return {status:String(p.status),index:Number(p.progress.length),country,version,mode,url,
      connect:p.mode==='connect'&&!p.ready,sections:terms.map(row=>row.slice(0,3).map(String))}
  }catch{
    return {error:action==='read'?'Terminez la lecture et vérifiez votre réponse.':'Opération impossible. Vérifiez les informations et actualisez la page.'} as const
  }
}

export async function reviewCards(id:string,revision:number,mode:string,decision:'approve'|'suspend'){
  const admin=await requireAdmin(['super_admin','operations'])
  const current=await cardAccount(id)
  if(mode!==current.mode||revision!==current.revision||!current.p)throw Error('Demande modifiée')
  const p=current.p
  if(decision==='approve')approve(p)
  else if(decision==='suspend')p.status='suspended'
  else throw Error('Décision invalide')
  p.reviewedBy=admin.user.id
  p.reviewedAt=new Date().toISOString()
  await persist(id,mode,revision,p)
}
