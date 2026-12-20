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
  let session,busy=false,elements,stripe,amount,ready=false;
  function send(event,data){if(session)parent.postMessage({source:'kobara',event,session_id:id,payment_id:session.payment_id,...data},session.parent_origin);}
  async function request(action,extra){
    const res=await fetch(api,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      body:JSON.stringify({action,method,...extra}),signal:AbortSignal.timeout(20000)});
    const data=await res.json();
    if(!res.ok){const failure=new Error('Payment request rejected');failure.code=data.code||data.error;throw failure;}
    return data;
  }
  document.getElementById('close').onclick=()=>{if(!busy)send('modal.closed');};
  async function pay(selectedMethod){
    if(busy)return;
    busy=true;button.disabled=true;document.getElementById('close').disabled=true;error.textContent='';
    try{
      const submitted=await elements.submit();if(submitted.error)throw submitted.error;
      const intent=await request('confirm',{expected:amount,method:selectedMethod});
      const back=new URL(location.href);back.hash=new URLSearchParams({token,method,returned:'1'}).toString();
      const result=await stripe.confirmPayment({elements,clientSecret:intent.clientSecret,
        confirmParams:{return_url:back.href},redirect:'if_required'});
      if(result.error)throw result.error;
      send('authorization.completed');
      status.textContent='Confirmation du paiement en cours…';
    }catch(e){error.textContent=safeMessage(e);busy=false;button.disabled=!ready;document.getElementById('close').disabled=false;}
  }
  async function setup(){
    if(parent===window)throw Error('Invalid embedding context');
    if(!/^[A-Za-z0-9_-]{43}$/.test(token||'')||!['card','card_group','apple_pay','google_pay'].includes(method))throw Error('Session invalide.');
    session=(await request('status')).data;
    if(parent===window)throw Error('Ouvrez le paiement depuis votre boutique.');
    document.getElementById('order').textContent=session.order_reference;
    document.getElementById('amount').textContent=session.amount+' '+session.currency;
    if(fragment.get('returned')==='1'||session.status!=='pending'){send('authorization.completed');return;}
    const quote=await request('quote',{method:'card_group'});amount=quote.amount;
    document.getElementById('order').textContent=[quote.merchant,quote.reference,session.order_reference].filter(Boolean).join(' · ');
    document.getElementById('amount').textContent=session.amount+' '+session.currency+' · Débit : '+(amount/100).toFixed(2)+' USD';
    stripe=window.Stripe(quote.pk,{locale:'fr'});
    const discover=fragment.get('discover')==='1',methods=discover?quote.methods.filter(method=>method!=='card'):quote.methods;
    const {mountKobaraCardElements}=await import('/kobara-card-elements.mjs');
    const hasCard=methods.includes('card');button.hidden=!hasCard;button.disabled=true;
    const mounted=mountKobaraCardElements({stripe,amount,methods,cardTarget:document.getElementById('fields'),walletTarget:document.getElementById('wallets'),
      onReady(value){ready=value;button.disabled=busy||!value;if(value)status.textContent='Saisissez vos informations de paiement.';},
      onWallets(value){
        if(!value.ready)return;
        if(discover){send('wallets.available',value);return;}
        document.getElementById('separator').hidden=!(hasCard&&(value.apple_pay||value.google_pay));
        if(!hasCard)status.textContent=value.apple_pay||value.google_pay?'Autorisez le paiement avec votre portefeuille.':'Aucun portefeuille compatible n’est disponible. Choisissez un autre moyen de paiement.';
      },onConfirm:pay,onError(value){error.textContent=safeMessage(value);}});
    elements=mounted.elements;button.onclick=()=>void pay('card');
    send('modal.ready');
  }
  const start=()=>setup().catch(e=>{error.textContent=safeMessage(e);status.textContent='';});
  if(document.readyState==='complete')void start();
  else window.addEventListener('load',start,{once:true});
})();
