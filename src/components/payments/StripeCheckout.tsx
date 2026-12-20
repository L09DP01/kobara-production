'use client'
import {useCallback,useEffect,useRef,useState} from 'react'
import {loadStripe,type Stripe,type StripeElements} from '@stripe/stripe-js'
import {createPortal} from 'react-dom'
import Image from 'next/image'
import {X} from 'lucide-react'
import {paymentPublicMessage} from '@/lib/payment-public-errors'
import {verifyCheckoutPayment} from '@/lib/verify-checkout-payment'

type Quote={pk:string;amount:number;methods:string[];merchant:string;reference:string;original:number;currency:string}
type Mounted={elements:StripeElements;destroy():void}
type MountOptions={stripe:Stripe;amount:number;methods:string[];cardTarget:HTMLElement;walletTarget:HTMLElement;
  onReady(value:boolean):void;onWallets(value:{apple_pay:boolean;google_pay:boolean;ready?:boolean}):void;
  onConfirm(method:string):Promise<void>;onError(error:unknown):void}

function verifiedRedirect(url?:string){
  if(!url)return
  const target=new URL(url,location.origin)
  if(target.protocol==='https:'||target.origin===location.origin)location.assign(target.href)
}

export function StripeCheckout({paymentId,openOnMount=false}:{paymentId:string;method?:string;openOnMount?:boolean}){
  const [open,setOpen]=useState(openOnMount),[message,setMessage]=useState('')
  const [quote,setQuote]=useState<Quote>(),[ready,setReady]=useState(false),[busy,setBusy]=useState(false)
  const [wallets,setWallets]=useState(false),[verification,setVerification]=useState('idle')
  const dialog=useRef<HTMLDialogElement>(null),fields=useRef<HTMLDivElement>(null),walletFields=useRef<HTMLDivElement>(null)
  const confirm=useRef<(method:string)=>Promise<void>>(undefined),checking=useRef<AbortController|null>(null)
  useEffect(()=>()=>checking.current?.abort(),[])
  const verify=useCallback(async()=>{
    checking.current?.abort();const controller=new AbortController();checking.current=controller
    setVerification('processing')
    const result=await verifyCheckoutPayment(paymentId,controller.signal)
    if(controller.signal.aborted)return
    setVerification(result.status)
    if(result.status==='succeeded')verifiedRedirect(result.redirectUrl)
    else if(['failed','canceled','expired'].includes(result.status))setMessage(result.status==='expired'?paymentPublicMessage('EXPIRED'):'Le paiement n’a pas été confirmé. Revenez à votre commande pour choisir un autre moyen.')
  },[paymentId])
  useEffect(()=>{
    if(!open)return
    dialog.current?.showModal()
    let stopped=false,mounted:Mounted|undefined
    const request=async(method:string,expected?:number)=>{
      const response=await fetch('/api/payments/stripe',{method:'POST',headers:{'Content-Type':'application/json'},
        signal:AbortSignal.timeout(20000),body:JSON.stringify({paymentId,method,quote:expected===undefined,expected})})
      const data=await response.json()
      if(!response.ok)throw {code:response.status===429?'RATE_LIMIT':data.code}
      return data
    }
    async function setup(){
      const current:Quote=await request('card_group')
      if(stopped)return
      setQuote(current);setReady(false);setWallets(false)
      const stripe=await loadStripe(current.pk,{locale:'fr'})
      if(stopped||!fields.current||!walletFields.current)return
      if(!stripe)throw Error('Elements unavailable')
      const runtimeUrl='/kobara-card-elements.mjs'
      const runtime=await import(/* webpackIgnore: true */ runtimeUrl) as {mountKobaraCardElements(options:MountOptions):Mounted}
      if(stopped)return
      let sending=false
      const pay=async(method:string)=>{
        if(sending||stopped||!mounted)return
        sending=true;setBusy(true);setMessage('')
        try{
          const submitted=await mounted.elements.submit();if(submitted.error)throw submitted.error
          const {clientSecret}=await request(method,current.amount)
          const back=new URL('/checkout/'+paymentId,location.origin)
          if(!location.hostname.startsWith('pay.'))back.pathname='/pay'+back.pathname
          back.searchParams.set('stripe_return','1')
          const result=await stripe!.confirmPayment({elements:mounted.elements,clientSecret,confirmParams:{return_url:back.href},redirect:'if_required'})
          if(result.error)throw result.error
          if(stopped)return
          setBusy(false);dialog.current?.close();void verify()
        }catch(error){if(!stopped){setMessage(paymentPublicMessage(error));setBusy(false)}sending=false}
      }
      confirm.current=pay
      mounted=runtime.mountKobaraCardElements({stripe,amount:current.amount,methods:current.methods,
        cardTarget:fields.current,walletTarget:walletFields.current,
        onReady:value=>{if(!stopped)setReady(value)},onWallets:value=>{if(!stopped){setWallets(value.apple_pay||value.google_pay);
          if(value.ready&&!value.apple_pay&&!value.google_pay&&!current.methods.includes('card'))setMessage('Aucun portefeuille compatible n’est disponible. Choisissez un autre moyen de paiement.')}},
        onConfirm:pay,onError:error=>{if(!stopped)setMessage(paymentPublicMessage(error))}})
    }
    void setup().catch(error=>{if(!stopped)setMessage(paymentPublicMessage(error))})
    return()=>{stopped=true;mounted?.destroy();confirm.current=undefined}
  },[open,paymentId,verify])
  const style='w-full rounded-lg bg-orange-500 p-3 font-semibold text-black disabled:opacity-50'
  const checkingStatus=verification==='processing'||verification==='pending'
  return <>
    <button type="button" disabled={checkingStatus} className={style} onClick={()=>{setQuote(undefined);setMessage('');setReady(false);setOpen(true)}}>Continuer avec Carte bancaire</button>
    {checkingStatus&&<div role="status" className="space-y-2 py-3 text-sm text-slate-300"><p>{verification==='processing'?'Vérification du paiement en cours…':'Le paiement est toujours en attente de confirmation. Ne payez pas une deuxième fois.'}</p>{verification==='pending'&&<button type="button" onClick={()=>void verify()} className="underline">Vérifier le statut</button>}</div>}
    {!open&&message&&<p role="alert" className="py-2 text-sm text-red-300">{message}</p>}
    {open&&createPortal(<dialog ref={dialog} aria-label="Paiement par carte" onCancel={event=>{if(busy)event.preventDefault()}} onClose={()=>{setReady(false);setOpen(false)}} className="m-auto max-h-[92dvh] w-[94%] max-w-md space-y-4 overflow-y-auto rounded-lg bg-[#101827] p-6 text-white backdrop:bg-black/70">
      <header className="flex items-center gap-2"><Image src="/Icone.png" alt="" width={28} height={28}/><strong>KOBARA</strong><button type="button" disabled={busy} title="Fermer" aria-label="Fermer le paiement" className="ml-auto p-2" onClick={()=>dialog.current?.close()}><X size={22}/></button></header>
      <h2 className="font-bold">Paiement par carte</h2>
      {quote&&<div className="space-y-1 text-sm text-slate-300"><p>{quote.merchant}</p><p>{quote.reference}</p><p>{quote.original} {quote.currency}</p>{(quote.currency!=='USD'||Number(quote.original)!==quote.amount/100)&&<p>Montant débité : {(quote.amount/100).toFixed(2)} USD</p>}</div>}
      {!quote&&!message&&<p role="status">Connexion sécurisée…</p>}
      <div ref={walletFields}/>
      {wallets&&quote?.methods.includes('card')&&<div className="flex items-center gap-3 text-xs text-slate-400"><span className="h-px flex-1 bg-white/10"/>Ou payer par carte<span className="h-px flex-1 bg-white/10"/></div>}
      <div ref={fields}/>
      {message&&<p role="alert" className="text-sm text-red-300">{message}</p>}
      {quote?.methods.includes('card')&&<button type="button" disabled={busy||!ready} className={style} onClick={()=>void confirm.current?.('card')}>{busy?'Vérification…':'Payer maintenant · '+(quote.amount/100).toFixed(2)+' USD'}</button>}
      <p className="text-center text-xs text-slate-300">Paiement sécurisé par Kobara</p>
    </dialog>,document.body)}
  </>
}

export function StripePending(){
  const [status,setStatus]=useState('processing')
  useEffect(()=>{
    history.replaceState(null,'',location.pathname+'?stripe_return=1')
    const controller=new AbortController(),paymentId=location.pathname.split('/').pop()||''
    void verifyCheckoutPayment(paymentId,controller.signal).then(result=>{
      if(controller.signal.aborted)return
      setStatus(result.status);if(result.status==='succeeded')verifiedRedirect(result.redirectUrl)
    })
    return()=>controller.abort()
  },[])
  return <p role="status" className="p-10 text-center">{['failed','canceled','expired'].includes(status)?'Le paiement n’a pas été confirmé. Revenez à votre commande.':'Confirmation bancaire en cours. Ne payez pas une deuxième fois.'}</p>
}
