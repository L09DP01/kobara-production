// Shared Stripe Elements implementation for hosted and isolated Kobara modals.
export function mountKobaraCardElements({stripe,amount,methods,cardTarget,walletTarget,onReady,onWallets,onConfirm,onError}){
  const elements=stripe.elements({mode:'payment',currency:'usd',amount,allowedPaymentMethodTypes:['card'],appearance:{theme:'night'}});
  const mounted=[];let stopped=false;
  onReady(false);onWallets({apple_pay:false,google_pay:false,ready:false});
  if(methods.includes('card')){
    const card=elements.create('payment',{layout:{type:'accordion',defaultCollapsed:false,radios:'never',spacedAccordionItems:false},
      fields:{billingDetails:{name:'auto'}},wallets:{applePay:'never',googlePay:'never',link:'never'}});
    card.on('ready',()=>{if(!stopped)onReady(true);});
    card.on('loaderror',()=>{if(!stopped){onReady(false);onError({code:'ELEMENT_UNAVAILABLE'});}});
    card.mount(cardTarget);mounted.push(card);
  }
  if(methods.includes('apple_pay')||methods.includes('google_pay')){
    const express=elements.create('expressCheckout',{paymentMethods:{
      applePay:methods.includes('apple_pay')?'auto':'never',googlePay:methods.includes('google_pay')?'auto':'never',
      link:'never',paypal:'never',amazonPay:'never',klarna:'never'}});
    express.on('ready',event=>{if(!stopped)onWallets({
      apple_pay:methods.includes('apple_pay')&&!!event.availablePaymentMethods?.applePay,
      google_pay:methods.includes('google_pay')&&!!event.availablePaymentMethods?.googlePay,
      ready:true,
    });});
    express.on('confirm',event=>{
      if(!stopped&&['apple_pay','google_pay'].includes(event.expressPaymentType)&&methods.includes(event.expressPaymentType)){
        void onConfirm(event.expressPaymentType);
      }
    });
    express.on('loaderror',()=>{if(!stopped)onWallets({apple_pay:false,google_pay:false,ready:true});});
    express.mount(walletTarget);mounted.push(express);
  }
  return {elements,destroy(){stopped=true;for(const element of mounted)element.destroy();}};
}
