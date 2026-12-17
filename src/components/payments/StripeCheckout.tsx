'use client'
import {useEffect,useRef,useState} from 'react'
import {loadStripe,type StripePaymentElement,type StripeExpressCheckoutElement} from '@stripe/stripe-js'
import {createPortal} from 'react-dom'
import {PaymentBrandMarks} from './PaymentBrandMarks'

export function useDeviceWallet(enabledPaymentMethods: { apple_pay: boolean; google_pay: boolean }) {
  const [wallet, setWallet] = useState<'apple_pay' | 'google_pay' | null>(null);
  useEffect(() => {
    const apple = (window as Window & { ApplePaySession?: { canMakePayments(): boolean } }).ApplePaySession;
    try {
      if (enabledPaymentMethods.apple_pay && apple?.canMakePayments()) {
        setWallet('apple_pay');
        return;
      }
    } catch { /* Apple Pay unavailable in this context */ }
    setWallet(enabledPaymentMethods.google_pay && !/iPhone|iPad|iPod/.test(navigator.userAgent) ? 'google_pay' : null);
  }, [enabledPaymentMethods.apple_pay, enabledPaymentMethods.google_pay]);
  return wallet;
}

const checkoutErrors: Record<string,string> = {
  ORIGIN: 'Ouvrez le lien de paiement directement dans votre navigateur.',
  CONFIG: 'La configuration Stripe de la boutique est incomplète ou incompatible avec le mode choisi.',
  EXPIRED: 'Cette commande a expiré. Créez une nouvelle commande depuis la boutique.',
  SESSION: 'Commande déjà traitée ou indisponible pour ce mode de paiement. Vérifiez son statut.',
  METHOD: 'Ce moyen de paiement est désactivé pour cette boutique.',
  MERCHANT: 'Le compte marchand ne peut pas accepter cette carte actuellement.',
  MARKETPLACE: 'Paiement par carte en attente d’activation sur la plateforme.',
  CONNECT: 'Le compte Stripe de la boutique est indisponible.',
  MINIMUM: 'Le montant converti doit atteindre 0,84 USD pour couvrir les frais de carte. Choisissez un autre moyen de paiement.',
  AMOUNT: 'Montant hors limites pour la carte.',
  EXCHANGE: 'Conversion indisponible. Réessayez plus tard.',
  QUOTE_CHANGED: 'Le montant a changé. Fermez et rouvrez cette fenêtre pour vérifier le nouveau montant.',
  RATE_LIMIT: 'Trop de tentatives. Patientez une minute.',
  DATABASE: 'Service de commande temporairement indisponible.',
  LOCK: 'La commande a changé. Vérifiez son statut avant de réessayer.',
  INTENT: 'Impossible de préparer le paiement Stripe. Vérifiez le statut de la commande.',
  BIND: 'Vérification de la commande nécessaire. Ne payez pas une deuxième fois.',
}

export function StripeCheckout({paymentId,method,openOnMount=false}:{paymentId:string;method:string;openOnMount?:boolean}){
  const [open,setOpen]=useState(false)
  useEffect(()=>{if(openOnMount)setOpen(true)},[openOnMount])
  const [message,setMessage]=useState('')
  const [label,setLabel]=useState('')
  const [order,setOrder]=useState('')
  const [ready,setReady]=useState(false)
  const [busy,setBusy]=useState(false)
  const dialog=useRef<HTMLDialogElement>(null)
  const fields=useRef<HTMLDivElement>(null)
  const confirm=useRef<()=>Promise<void>>(undefined)
  const name=method==='card'?'Carte bancaire':method==='apple_pay'?'Apple Pay':'Google Pay'
  useEffect(()=>{
    if(!open)return
    dialog.current?.showModal()
    let stopped=false
    let element:StripePaymentElement|StripeExpressCheckoutElement|undefined
    const request=async(expected?:number)=>{
      const res=await fetch('/api/payments/stripe',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({paymentId,method,quote:expected===undefined,expected})})
      if(!res.ok){
        const data = await res.json().catch(()=>null)
        const code = typeof data?.code==='string' && Object.hasOwn(checkoutErrors,data.code)
          ? data.code : res.status===429 ? 'RATE_LIMIT' : 'HTTP_'+res.status
        const trace = typeof data?.trace==='string' && /^[a-f0-9-]{12}$/.test(data.trace) ? ' · '+data.trace : ''
        throw Error((checkoutErrors[code] || 'La boutique ne peut pas joindre le service de paiement.')+' ('+code+trace+')')
      }
      return res.json()
    }
    async function setup(){
      const {pk,amount,merchant,reference,original,currency}=await request()
      if(stopped)return
      setOrder([merchant,reference,original+' '+currency].filter(Boolean).join(' · '))
      const stripe=await loadStripe(pk,{locale:'fr'})
      if(stopped||!fields.current)return
      if(!stripe)throw Error('Stripe indisponible')
      const elements=stripe.elements({mode:'payment',currency:'usd',amount,allowedPaymentMethodTypes:['card'],appearance:{theme:'night'}})
      setLabel((amount/100).toFixed(2)+' USD')
      let sending=false
      const pay=async()=>{
        if(sending||stopped)return
        sending=true;setBusy(true);setMessage('')
        try{
          const submitted=await elements.submit()
          if(submitted.error)throw Error(submitted.error.message)
          const {clientSecret}=await request(amount)
          const back=new URL('/checkout/'+paymentId,location.origin)
          if(location.hostname==='localhost'||location.hostname==='127.0.0.1')back.pathname='/pay'+back.pathname
          back.searchParams.set('stripe_return','1')
          const result=await stripe.confirmPayment({elements,clientSecret,confirmParams:{return_url:back.href},redirect:'if_required'})
          if(result.error)throw Error(result.error.message)
          location.assign(back.href)
        }catch(e){setMessage(e instanceof Error?e.message:'Vérification nécessaire.');sending=false;setBusy(false)}
      }
      confirm.current=pay
      if(method==='card'){
        element=elements.create('payment',{fields:{billingDetails:{name:'auto'}},wallets:{applePay:'never',googlePay:'never',link:'never'}})
        element.on('ready',()=>{if(!stopped)setReady(true)})
        element.on('loaderror',()=>setMessage('Impossible de charger le formulaire sécurisé.'))
      }else{
        const wallet=method==='apple_pay'?'applePay':'googlePay'
        element=elements.create('expressCheckout',{paymentMethods:{applePay:wallet==='applePay'?'auto':'never',googlePay:wallet==='googlePay'?'auto':'never',link:'never',paypal:'never',amazonPay:'never',klarna:'never'}})
        element.on('ready',e=>{if(!e.availablePaymentMethods?.[wallet])setMessage('Portefeuille indisponible sur ce navigateur.')})
        element.on('confirm',pay)
      }
      element.mount(fields.current)
    }
    setup().catch(e=>{if(!stopped)setMessage(e.message)})
    return ()=>{stopped=true;element?.destroy();confirm.current=undefined}
  },[open,method,paymentId])
  const style='w-full rounded-lg bg-orange-500 p-3 font-semibold text-black disabled:opacity-50'
  return <><button type="button" className={style} onClick={()=>{setLabel('');setMessage('');setOpen(true)}}>Continuer avec {name}</button>
  {open&&createPortal(<dialog ref={dialog} aria-label={name} onCancel={e=>{if(busy)e.preventDefault()}} onClose={()=>{setReady(false);setOpen(false)}} className="m-auto max-h-[92dvh] w-[94%] max-w-md overflow-y-auto space-y-4 rounded-lg bg-[#101827] p-6 text-white backdrop:bg-black/70">
    <button type="button" className="float-right" disabled={busy} onClick={()=>dialog.current?.close()}>Fermer</button>
    <strong>KOBARA</strong>
    <h2 className="font-bold">{method==='card'?'Paiement par carte':name}</h2>
    <p className="break-words text-sm text-slate-300">{order}</p>
    {method==='card'&&<PaymentBrandMarks method="card"/>}
    <p role="status">{label||(!message&&'Connexion sécurisée…')}</p>
    <div ref={fields}/>
    {message&&<p role="alert" className="text-red-300">{message}</p>}
    {method==='card'&&<button type="button" disabled={busy||!ready} className={style} onClick={()=>confirm.current?.()}>{busy?'Vérification…':'Payer maintenant · '+label}</button>}
    <p className="text-center text-xs text-slate-300">Paiement sécurisé par Stripe</p>
  </dialog>,document.body)}</>
}

export function StripePending(){
  useEffect(()=>{
    history.replaceState(null,'',location.pathname+'?stripe_return=1')
    const timer=setTimeout(()=>location.reload(),4000)
    return()=>clearTimeout(timer)
  },[])
  return <p role="status" className="p-10 text-center">Confirmation bancaire en cours. Ne payez pas une deuxième fois.</p>
}
