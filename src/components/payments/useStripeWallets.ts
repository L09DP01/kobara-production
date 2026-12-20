'use client'
import {useEffect,useState} from 'react'
import {loadStripe,type StripeExpressCheckoutElement} from '@stripe/stripe-js'

export type WalletConfig={pk:string;amount:number;apple_pay?:boolean;google_pay?:boolean}
export function useStripeWallets(config?:WalletConfig){
  const [result,set]=useState<{key:string;apple_pay:boolean;google_pay:boolean}>()
  const pk=config?.pk, amount=config?.amount
  const apple=config?.apple_pay!==false,google=config?.google_pay!==false
  const key=pk+':'+amount+':'+apple+':'+google
  useEffect(()=>{
    if(!pk||!amount||amount<=0)return
    let stopped=false
    let element:StripeExpressCheckoutElement|undefined
    const host=document.createElement('div')
    // Stripe must be able to lay out its iframe to report wallet availability.
    host.setAttribute('aria-hidden','true')
    host.style.cssText='position:fixed;top:0;left:0;width:min(360px,100vw);opacity:0;pointer-events:none;z-index:-1'
    document.body.appendChild(host)
    void loadStripe(pk,{locale:'fr'}).then(stripe=>{
      if(stopped||!stripe)return
      const elements=stripe.elements({mode:'payment',currency:'usd',amount,allowedPaymentMethodTypes:['card']})
      element=elements.create('expressCheckout',{paymentMethods:{applePay:apple?'auto':'never',googlePay:google?'auto':'never',link:'never',paypal:'never',amazonPay:'never',klarna:'never'}})
      element.on('ready',({availablePaymentMethods:m})=>{
        if(!stopped)set({key,apple_pay:apple&&!!m?.applePay,google_pay:google&&!!m?.googlePay})
      })
      element.mount(host)
    }).catch(()=>{ /* Keep other payment methods available if Stripe.js is blocked. */ })
    return ()=>{stopped=true;element?.destroy();host.remove()}
  },[pk,amount,key,apple,google])
  return result?.key===key?result:{apple_pay:false,google_pay:false}
}
