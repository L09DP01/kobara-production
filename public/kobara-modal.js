(function(){
  'use strict';
  const id=location.pathname.split('/').pop();
  const fragment=new URLSearchParams(location.hash.slice(1));
  const token=fragment.get('token'),method=fragment.get('method');
  history.replaceState(null,'',location.pathname);
  const safeMessage=window.KobaraPaymentErrors.message;
  const api='/api/checkout/browser/'+encodeURIComponent(id);
  const status=document.getElementById('status'),error=document.getElementById('error');
  const button=document.getElementById('pay');
  let session,busy=false,elements,stripe,amount;
  function send(event,data){if(session)parent.postMessage({source:'kobara',event,session_id:id,payment_id:session.payment_id,...data},session.parent_origin);}
  async function request(action,extra){
    const res=await fetch(api,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      body:JSON.stringify({action,method,...extra}),signal:AbortSignal.timeout(20000)});
    const data=await res.json();
    if(!res.ok){const failure=new Error('Payment request rejected');failure.code=data.code||data.error;throw failure;}
    return data;
  }
  document.getElementById('close').onclick=()=>{if(!busy)send('modal.closed');};
  async function pay(){
    if(busy)return;
    busy=true;button.disabled=true;error.textContent='';
    try{
      const submitted=await elements.submit();if(submitted.error)throw submitted.error;
      const intent=await request('confirm',{expected:amount});
      const back=new URL(location.href);back.hash=new URLSearchParams({token,method,returned:'1'}).toString();
      const result=await stripe.confirmPayment({elements,clientSecret:intent.clientSecret,
        confirmParams:{return_url:back.href},redirect:'if_required'});
      if(result.error)throw result.error;
      send('authorization.completed');
      status.textContent='Confirmation du paiement en cours…';
    }catch(e){error.textContent=safeMessage(e);busy=false;button.disabled=false;}
  }
  async function setup(){
    if(parent===window)throw Error('Invalid embedding context');
    if(!/^[A-Za-z0-9_-]{43}$/.test(token||'')||!['card','apple_pay','google_pay'].includes(method))throw Error('Session invalide.');
    session=(await request('status')).data;
    if(parent===window)throw Error('Ouvrez le paiement depuis votre boutique.');
    document.getElementById('order').textContent=session.order_reference;
    document.getElementById('amount').textContent=session.amount+' '+session.currency;
    if(fragment.get('returned')==='1'||session.status!=='pending'){send('authorization.completed');return;}
    const quote=await request('quote');amount=quote.amount;
    document.getElementById('order').textContent=[quote.merchant,quote.reference,session.order_reference].filter(Boolean).join(' · ');
    document.getElementById('amount').textContent=session.amount+' '+session.currency+' · Débit : '+(amount/100).toFixed(2)+' USD';
    stripe=window.Stripe(quote.pk,{locale:'fr'});
    elements=stripe.elements({mode:'payment',currency:'usd',amount,allowedPaymentMethodTypes:['card'],appearance:{theme:'night'}});
    if(fragment.get('discover')==='1'){
      const probe=elements.create('expressCheckout',{paymentMethods:{applePay:'auto',googlePay:'auto',link:'never',paypal:'never',amazonPay:'never',klarna:'never'}});
      probe.on('ready',e=>send('wallets.available',{apple_pay:!!e.availablePaymentMethods?.applePay,google_pay:!!e.availablePaymentMethods?.googlePay}));
      probe.mount('#fields');return;
    }
    if(method==='card'){
      const card=elements.create('payment',{wallets:{applePay:'never',googlePay:'never',link:'never'}});
      card.on('ready',()=>{status.textContent='Saisissez vos informations de paiement.';button.hidden=false;});
      card.mount('#fields');button.onclick=pay;
    }else{
      const wallet=method==='apple_pay'?'applePay':'googlePay';
      const element=elements.create('expressCheckout',{paymentMethods:{applePay:wallet==='applePay'?'auto':'never',
        googlePay:wallet==='googlePay'?'auto':'never',link:'never',paypal:'never',amazonPay:'never',klarna:'never'}});
      element.on('ready',e=>{status.textContent=e.availablePaymentMethods?.[wallet]?'Autorisez le paiement avec votre portefeuille.':'Ce portefeuille n’est pas disponible sur cet appareil.';});
      element.on('confirm',pay);element.mount('#fields');
    }
    send('modal.ready');
  }
  const start=()=>setup().catch(e=>{error.textContent=safeMessage(e);status.textContent='';});
  if(document.readyState==='complete')void start();
  else window.addEventListener('load',start,{once:true});
})();
