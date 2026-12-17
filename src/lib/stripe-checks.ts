import Stripe from 'stripe'

export function validStripeKeys(mode:string|null,key:string,pk:string,signing:string){
  return (mode==='live'||mode==='test')&&key.startsWith('sk_'+mode+'_')&&pk.startsWith('pk_'+mode+'_')&&signing.startsWith('whsec_')
}

export function cardFee(amount:number){
  if(!Number.isSafeInteger(amount)||amount>99999999)throw Error('Montant invalide')
  const fee=Math.round(amount*35/1000)+80
  if(amount<=fee)throw Error('Montant insuffisant')
  return fee
}

export async function verifyStripeEvent(stripe:Stripe,body:string,signature:string,signing:string,mode:'test'|'live'){
  const event=await stripe.webhooks.constructEventAsync(body,signature,signing,300,Stripe.createSubtleCryptoProvider())
  if(event.livemode!==(mode==='live')||event.account)throw Error('Événement incompatible')
  return event
}

export function matchesPayment(pi:Pick<Stripe.PaymentIntent,'status'|'currency'|'amount_received'|'transfer_data'|'application_fee_amount'|'amount'>,
  p:{amount_usd:number;fee_amount_usd:number;stripe_destination:string|null}){
  return pi.status==='succeeded'&&pi.currency==='usd'&&pi.amount===pi.amount_received&&
    pi.amount_received===Math.round(p.amount_usd*100)&&
    (pi.transfer_data?.destination??null)===p.stripe_destination&&
    (p.stripe_destination?pi.application_fee_amount===Math.round(p.fee_amount_usd*100):pi.application_fee_amount===null)
}
