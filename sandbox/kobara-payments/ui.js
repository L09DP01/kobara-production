const $=s=>document.querySelector(s)
const dialog=$('dialog'),app=$('#app'),body=$('#body')
let state, elements
const labels={card:'Carte de débit ou crédit',apple_pay:'Apple Pay',google_pay:'Google Pay',paypal:'PayPal'}
function fail(e){$(dialog.open?'dialog p[role]':'#error').textContent=e.message}
async function api(action,data={}){
  const r=await fetch('/sandbox',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,country:$('#country').value,version:state?.version,...data})})
  const result=await r.json()
  if(!r.ok)throw Error(result.error)
  state=result
  return result
}
function button(root,label,fn,disabled=false){
  const b=document.createElement('button')
  b.textContent=label
  b.disabled=disabled
  b.onclick=async()=>{
    b.disabled=true
    $('#error').textContent=$('dialog p[role]').textContent=''
    try{await fn()}catch(e){fail(e)}finally{b.disabled=disabled}
  }
  root.append(b,document.createTextNode(' '))
  return b
}
$('#close').onclick=()=>dialog.close()
dialog.onclose=()=>{elements?.destroy();elements=null;body.replaceChildren()}
$('#country').onchange=()=>refresh().catch(fail)
async function refresh(action='state',data={}){
  const {p,terms,order,configured}=await api(action,data)
  const i=p.progress.length
  app.innerHTML='<p>'+({draft:'À configurer',pending:'En attente',approved:'Approuvé'})[p.status]+' · '+i+'/'+terms.length+' sections validées</p><progress max="'+terms.length+'" value="'+i+'"></progress>'
  if(p.status==='draft'){
    if(i<terms.length){
      button(app,i?'Continuer la lecture':'Configurer mon compte USD',async()=>{
        await api('start',{index:i})
        const [title,text,question]=terms[i]
        body.innerHTML='<h2>'+title+'</h2><article style="max-height:25vh;overflow:auto" tabindex="0">'+text+'</article><p>'+question+'</p>'
        dialog.showModal()
        const article=$('article')
        let end=false
        article.onscroll=()=>{if(article.scrollTop+article.clientHeight>=article.scrollHeight-2)end=true}
        article.onscroll()
        for(const answer of [true,false])button(body,answer?'Oui':'Non',async()=>{
          await refresh('read',{index:i,end,answer})
          dialog.close()
        })
      })
    }else{
      app.insertAdjacentHTML('beforeend','<form><select name="mode"><option value="kobara">Continuer avec Kobara</option>'+(p.country==='US'?'<option value="connect">Connecter mon Stripe</option>':'')+'</select><input name="shop" required type="url" placeholder="https://boutique.example"><textarea name="activity" required minlength="20" placeholder="Décrivez votre activité"></textarea><label><input required type="checkbox" name="accept"> J’accepte les conditions de test, les frais et la politique de litiges.</label><button class="primary" disabled>Envoyer ma demande</button></form>')
      const f=$('form')
      f.oninput=()=>f.querySelector('button').disabled=!f.checkValidity()
      f.onsubmit=e=>{e.preventDefault();if(f.checkValidity())refresh('submit',{...Object.fromEntries(new FormData(f)),accept:true}).catch(fail)}
    }
  }
  if(p.status==='pending'){
    const needs=p.mode==='connect'&&!p.ready
    if(needs){
      button(app,'Connecter Stripe Sandbox',async()=>location.assign((await api('connect')).url))
      button(app,'Vérifier la connexion',()=>refresh('verify'))
    }
    const summary=document.createElement('p')
    summary.textContent=p.shop+' · '+p.activity
    app.append(summary)
    button(app,'Simuler l’approbation administrateur',()=>refresh('approve'),needs)
  }
  app.insertAdjacentHTML('beforeend','<h2>Moyens de paiement</h2>')
  for(const [key,label] of Object.entries(labels)){
    button(app,label+' : '+(p.methods.includes(key)?'actif':'inactif'),()=>refresh('toggle',{key}),p.status!=='approved')
  }
  if(p.status!=='approved')return
  app.insertAdjacentHTML('beforeend','<section><h2>Boutique test · 100 USD</h2><small>'+order.id+'</small></section>')
  if(order.status==='succeeded'){app.append('Paiement de test confirmé');return}
  for(const key of p.methods)button(app,labels[key]+(key==='paypal'?' (non connecté)':''),()=>checkout(key),key==='paypal'||!configured)
  if(!configured)app.append('Clés Stripe de test manquantes.')
  if(order.intent)button(app,'Vérifier le paiement',()=>refresh('status'))
}
let loading
async function checkout(key){
  body.innerHTML='<h2>'+labels[key]+'</h2><div id="fields"></div>'
  dialog.showModal()
  const fields=$('#fields')
  loading??=new Promise((resolve,reject)=>{
    const script=document.createElement('script')
    script.src='https://js.stripe.com/v3/'
    script.onload=resolve
    script.onerror=()=>reject(Error('Stripe indisponible'))
    document.head.append(script)
  })
  await loading
  const {clientSecret,pk}=await api('checkout',{key})
  if(!fields.isConnected)return
  const stripe=window.Stripe(pk)
  const group=stripe.elements({clientSecret})
  const pay=async()=>{
    const result=await stripe.confirmPayment({elements:group,confirmParams:{return_url:location.origin+'/?country='+state.p.country},redirect:'if_required'})
    if(result.error)throw Error(result.error.message)
    dialog.close()
    await refresh('status')
  }
  if(key==='card'){
    elements=group.create('payment',{wallets:{applePay:'never',googlePay:'never'}})
    button(body,'Payer 100 USD',pay).className='primary'
  }else{
    elements=group.create('expressCheckout',{paymentMethods:{applePay:key==='apple_pay'?'auto':'never',googlePay:key==='google_pay'?'auto':'never',link:'never',paypal:'never',amazonPay:'never',klarna:'never'}})
    elements.on('ready',e=>{if(!e.availablePaymentMethods)fail(Error('Portefeuille indisponible sur cet appareil.'))})
    elements.on('confirm',()=>pay().catch(fail))
  }
  elements.mount(fields)
}
if(new URLSearchParams(location.search).get('country')==='HT')$('#country').value='HT'
refresh().then(()=>{if(state.order.intent)return refresh('status')}).catch(fail)
