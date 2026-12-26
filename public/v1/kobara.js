(function(global){
  'use strict';
  const host='https://kobara.app',api='https://api.kobara.app/v1/checkout/sessions/';
  const labels={card:'Carte bancaire',apple_pay:'Apple Pay',google_pay:'Google Pay',moncash:'MonCash',natcash:'NatCash',paypal:'PayPal'};
  function initialize(config){
    if(!config||!config.sessionId||!/^[A-Za-z0-9_-]{43}$/.test(config.clientToken||''))throw Error('Session Kobara requise.');
    const id=config.sessionId,token=config.clientToken;
    const listeners=new Map();let modal=null,pollController=null,destroyed=false,starting=false,modalCleanup=null;
    const mounted=new Set();
    function emit(event,payload){for(const fn of listeners.get(event)||[])fn({event,session_id:id,...payload});}
    async function session(){
      const response=await fetch(api+encodeURIComponent(id),{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(10000)});
      if(!response.ok)throw Error('Session de paiement indisponible.');
      return (await response.json()).data;
    }
    function frame(method,discover){
      const iframe=document.createElement('iframe');
      iframe.src=host+'/api/checkout/modal/'+encodeURIComponent(id)+'#'+new URLSearchParams({token,method,...(discover?{discover:'1'}:{})});
      iframe.title='Paiement sécurisé Kobara';iframe.allow='payment';iframe.referrerPolicy='no-referrer';
      iframe.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox');
      return iframe;
    }
    async function methods(){
      const s=await session();
      if(s.status!=='pending')return [];
      let available={apple_pay:false,google_pay:false};
      const wallet=s.payment_methods.find(m=>m==='apple_pay'||m==='google_pay');
      if(wallet)available=await new Promise(resolve=>{
        const probe=frame(wallet,true);
        probe.style.cssText='position:fixed;width:360px;height:160px;opacity:0;pointer-events:none;z-index:-1';
        probe.setAttribute('aria-hidden','true');probe.tabIndex=-1;
        const done=value=>{clearTimeout(timer);global.removeEventListener('message',receive);probe.remove();resolve(value);};
        function receive(e){if(e.origin!==host||e.source!==probe.contentWindow||e.data?.source!=='kobara'||e.data.session_id!==id||e.data.event!=='wallets.available')return;
          done({apple_pay:e.data.apple_pay===true,google_pay:e.data.google_pay===true});}
        const timer=setTimeout(()=>done(available),10000);
        global.addEventListener('message',receive);document.body.append(probe);
      });
      const cardOptions=s.payment_methods.filter(m=>m==='card'||['apple_pay','google_pay'].includes(m)&&available[m]);
      const categories=[];
      for(const method of s.payment_methods){
        const category=['card','apple_pay','google_pay'].includes(method)?'card':method;
        if(!['card','paypal','moncash','natcash'].includes(category)||categories.some(item=>item.id===category)||category==='card'&&!cardOptions.length)continue;
        categories.push({id:category,display_name:labels[category],...(category==='card'?{options:cardOptions}:{})});
      }
      return categories;
    }
    async function verify(){
      pollController?.abort();const controller=new AbortController();pollController=controller;
      emit('payment.processing',{});
      for(let attempt=0;attempt<24&&!controller.signal.aborted&&!destroyed;attempt++){
        let s;
        try{s=await session();}catch{if(attempt===23)break;}
        if(controller.signal.aborted||destroyed)return {status:'pending'};
        if(s){
          const payload={payment_id:s.payment_id,order_reference:s.order_reference,status:s.status};
          if(['succeeded','failed','canceled','expired','refunded'].includes(s.status)){emit('payment.'+s.status,payload);return s;}
          if(s.status==='requires_action')emit('payment.requires_action',payload);
        }
        await new Promise(resolve=>setTimeout(resolve,2500));
      }
      if(!controller.signal.aborted&&!destroyed)emit('payment.processing',{status:'pending'});return {status:'pending'};
    }
    function close(){modalCleanup?.();modalCleanup=null;if(modal){modal.close();modal.remove();modal=null;emit('modal.closed',{});}}
    async function start({method}){
      if(destroyed)throw Error('Cette instance Kobara a été fermée.');
      if(starting||modal)throw Error('Un paiement est déjà ouvert.');
      starting=true;
      try{
        const s=await session();
        if(s.status==='succeeded')return verify();
        const cardCategory=method==='card'&&s.payment_methods.some(m=>['card','apple_pay','google_pay'].includes(m));
        if(s.status!=='pending'||!cardCategory&&!s.payment_methods.includes(method))throw Error('Moyen de paiement indisponible.');
        const response=await fetch(api+encodeURIComponent(id)+'/confirm',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({method}),signal:AbortSignal.timeout(10000)});
        if(!response.ok)throw Error('Ce moyen de paiement ne peut pas être ouvert.');
        emit('payment_method.selected',{method,payment_id:s.payment_id});
        if(method==='paypal'){
          const result=await response.json();
          const url=new URL(result.data.url);
          if(result.data.type!=='redirect'||result.data.payment_id!==s.payment_id||url.origin!=='https://www.paypal.com'||url.username||url.password)throw Error('Lien PayPal invalide.');
          global.location.assign(url.href);return;
        }
        if(['moncash','natcash'].includes(method)){
          const url=new URL('/checkout/'+s.payment_id,'https://pay.kobara.app');url.searchParams.set('method',method);
          global.location.assign(url.href);return;
        }
        if(!['card','apple_pay','google_pay'].includes(method))throw Error('Moyen inconnu.');
        if(!(await methods()).some(m=>m.id==='card'&&(method==='card'||m.options?.includes(method))))throw Error('Portefeuille indisponible.');
        const previous=document.activeElement;
        modal=document.createElement('dialog');modal.setAttribute('aria-label','Paiement sécurisé Kobara');
        modal.style.cssText='padding:0;border:0;border-radius:8px;width:min(480px,96vw);height:min(720px,94dvh);background:#101827;overflow:hidden;max-width:96vw;max-height:94dvh';
        const iframe=frame(method,false);iframe.style.cssText='display:block;width:100%;height:100%;border:0';
        modal.append(iframe);document.body.append(modal);modal.showModal();emit('modal.opened',{payment_id:s.payment_id});
        function receive(e){
          if(e.origin!==host||e.source!==iframe.contentWindow||e.data?.source!=='kobara'||e.data.session_id!==id)return;
          if(['authorization.completed','modal.closed'].includes(e.data.event)){
            global.removeEventListener('message',receive);close();previous?.focus();void verify();
          }
        }
        global.addEventListener('message',receive);
        modalCleanup=()=>global.removeEventListener('message',receive);
        modal.addEventListener('cancel',()=>{global.removeEventListener('message',receive);close();previous?.focus();void verify();},{once:true});
      }catch{const error=new Error('Le paiement ne peut pas être ouvert. Vérifiez votre commande avant de réessayer.');emit('checkout.error',{message:error.message});throw error;}finally{starting=false;}
    }
    async function mount({container}){
      const node=typeof container==='string'?document.querySelector(container):container;
      if(!node)throw Error('Emplacement introuvable.');
      const s=await session();const appearance=s.widget?.appearance||{};
      const root=document.createElement('div');root.style.cssText='display:grid;gap:10px;'+(appearance.layout==='grid'?'grid-template-columns:repeat(2,minmax(0,1fr));':'')+
        (appearance.theme==='light'?'background:#fff;color:#101827;':'background:#101827;color:#fff;');
      const color=/^#[a-f0-9]{6}$/i.test(appearance.color||'')?appearance.color:'#ff6500';
      const radius=Math.max(0,Math.min(8,Number(appearance.borderRadius)||6));
      for(const method of await methods()){
        const button=document.createElement('button');button.type='button';button.textContent=method.display_name;
        const logo=document.createElement('img');
        logo.src=host+(method.id==='moncash'?'/moncash.png':method.id==='natcash'?'/natcash.png':'/payment-brands/'+({card:'visa',apple_pay:'apple-pay',google_pay:'google-pay',paypal:'paypal'}[method.id])+'.svg');
        logo.alt='';logo.style.cssText='float:right;width:auto;height:22px;max-width:64px;object-fit:contain';button.append(logo);
        button.style.cssText='padding:14px;text-align:left;background:transparent;border:1px solid '+color+';border-radius:'+radius+'px;color:inherit;font:inherit;cursor:pointer';
        button.onclick=()=>{void start({method:method.id}).catch(()=>{});};root.append(button);
      }
      node.replaceChildren(root);mounted.add(root);emit('checkout.ready',{});
      return ()=>{root.remove();mounted.delete(root);};
    }
    return Object.freeze({version:'1.0.0',on(event,fn){
      if(typeof fn!=='function')throw Error('Écouteur invalide.');
      if(!listeners.has(event))listeners.set(event,new Set());listeners.get(event).add(fn);
      return ()=>listeners.get(event)?.delete(fn);
    },paymentMethods:{list:methods},payments:{start,status:session,verify},widget:{mount},
    destroy(){destroyed=true;pollController?.abort();close();for(const root of mounted)root.remove();mounted.clear();listeners.clear();}});
  }
  global.Kobara=Object.freeze({initialize});
})(window);
