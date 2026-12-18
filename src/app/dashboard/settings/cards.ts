'use server'
import {getCurrentUserAndMerchant} from '@/utils/supabase/auth-helper'
import {createAdminClient} from '@/utils/supabase/admin'
import {requireAdmin} from '@/lib/auth/require-admin'
import {revalidatePath} from 'next/cache'
import {connectStatus} from '@/lib/server/payments/stripe'
import {getRuntimeEnvironmentValue as env} from '@/lib/server/runtime-env'
import {cardAccount,stripeClient,stripeMode} from '@/lib/server/payments/stripe'
import {profile,step,submit,approve,terms,version} from '@/lib/card-consent.mjs'
import {parseCheckoutDomains} from '@/lib/checkout-domains'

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
    if(action==='start'||action==='read')step(p,{...data,action})
    else if(action==='submit'){
      if(typeof data.shop!=='string'||data.shop.length>500||typeof data.activity!=='string'||data.activity.length>1500)throw Error()
      submit(p,data)
      p.checkoutOrigins=parseCheckoutDomains(data.domains,String(data.shop))
      p.owner=user.id
    }else if(action==='domains'){
      if(p.status!=='approved'||typeof p.shop!=='string')throw Error()
      p.checkoutOrigins=parseCheckoutDomains(data.domains,p.shop)
      p.status='pending'
    }else if(action==='disconnect'){
      if(country!=='US'||p.mode!=='connect'||!p.account)throw Error()
      p.disconnected=true
      p.ready=false
    }else if(action==='connect'){
      if(country!=='US'||!['pending','approved'].includes(p.status)||p.mode!=='connect')throw Error()
      const {stripe}=stripeClient()
      p.account??=(await stripe.accounts.create({type:'standard',country:'US'},{idempotencyKey:'kobara-onboard-'+mode+'-'+id})).id
      const account=await stripe.accounts.retrieve(p.account)
      Object.assign(p,connectStatus(account),{disconnected:false})
      if(!p.ready){
        const back=env('STRIPE_CONNECT_REDIRECT_URI')||'https://dashboard.kobara.app/settings'
        if(new URL(back).protocol!=='https:')throw Error()
        url=(await stripe.accountLinks.create({account:p.account,type:'account_onboarding',refresh_url:back,return_url:back})).url
      }
    }else if(action!=='state')throw Error()
    if(action!=='state'){
      await persist(id,mode,revision,p)
      revalidatePath('/dashboard/settings')
    }
    if(action==='submit'||action==='connect')revalidatePath('/system-core','layout')
    return {status:String(p.status),index:Number(p.progress.length),country,version,mode,url,
      charges:!!p.charges,payouts:!!p.payouts,linked:!!p.account&&!p.disconnected,
      requirements:(p.requirements||[]).join(', '),usesConnect:p.mode==='connect',
      connect:p.mode==='connect'&&!p.ready,origins:Array.isArray(p.checkoutOrigins)?p.checkoutOrigins.map(String):[],sections:terms.map(row=>row.slice(0,3).map(String))}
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
  const origins=parseCheckoutDomains((p.checkoutOrigins||[]).join('\n'),p.shop)
  const {error}=await createAdminClient().rpc('review_kobara_card_domains',{
    p_merchant:id,p_environment:mode,p_revision:revision,p_profile:p,p_origins:decision==='approve'?origins:[]
  })
  if(error)throw Error('Validation impossible. Vérifiez la migration et actualisez la demande.')
  revalidatePath('/system-core','layout')
}
