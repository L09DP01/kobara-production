import 'server-only'
import Stripe from 'stripe'
import {validStripeKeys} from '@/lib/stripe-checks'
import {getRuntimeEnvironmentValue as env} from '@/lib/server/runtime-env'
import {createAdminClient} from '@/utils/supabase/admin'
import {PayPalService} from './paypal'
import {version} from '@/lib/card-consent.mjs'

export function stripeMode():'live'|'test'|null {
  const mode=env('KOBARA_STRIPE_MODE')
  return mode==='test'||mode==='live'?mode:null
}
export function stripeClient(){
  const mode=stripeMode()
  const key=env('STRIPE_SECRET_KEY')
  const pk=env('NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY')
  const signing=env('STRIPE_WEBHOOK_SECRET')
  if(!mode || !validStripeKeys(mode,key,pk,signing))throw Error('Configuration Stripe incompatible')
  return {stripe:new Stripe(key,{httpClient:Stripe.createFetchHttpClient()}),pk,mode,signing}
}
export async function cardAccount(id:string){
  const db=createAdminClient()
  const mode=stripeMode()
  if(!mode)throw Error('Stripe désactivé')
  const [merchant,account,usd]=await Promise.all([
    db.from('merchants').select('address,kyc_status').eq('id',id).eq('status','active').single(),
    db.from('kobara_card_accounts').select('profile,revision').eq('merchant_id',id).eq('environment',mode).maybeSingle(),
    PayPalService.getMerchantUsdAccountState({id})
  ])
  if(account.error || !merchant.data || !usd.isActive || merchant.data.kyc_status!=='approved')throw Error('Compte USD ou KYC indisponible')
  const raw=merchant.data.address
  const address=typeof raw==='string'?JSON.parse(raw):raw
  const label=String(address?.country||'').toLowerCase().trim()
  const country=['us','usa','united states','united states of america','états-unis','etats-unis'].includes(label)?'US':['ht','haiti','haïti'].includes(label)?'HT':null
  if(!country)throw Error('Pays non pris en charge')
  const p=account.data?.profile
  if(p && p.country!==country)throw Error('Pays à revérifier')
  return {mode,country,p,revision:account.data?.revision}
}
export class MarketplacePendingError extends Error {}
export async function approvedCardAccount(id:string){
  const {p,mode}=await cardAccount(id)
  if(p?.status!=='approved'||p.accepted?.version!==version || !p.reviewedBy)throw Error('Activation requise')
  if(p.mode==='connect'){
    if(p.country!=='US'||!p.account||!p.ready)throw Error('Connexion requise')
  }else if(p.mode!=='kobara')throw Error('Activation requise')
  else if(mode==='live' && env('STRIPE_MARKETPLACE_APPROVED')!=='true')throw new MarketplacePendingError('Autorisation marketplace requise')
  return p
}
