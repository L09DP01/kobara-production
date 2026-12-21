'use client'
import {useEffect,useState,useRef} from 'react'
import {configureCards} from '../cards'

type State=Exclude<Awaited<ReturnType<typeof configureCards>>,null|{error:string}>
export function CardSetup(){
  const [s,set]=useState<State>()
  const [busy,lock]=useState(false)
  const [error,fail]=useState('')
  const dialog=useRef<HTMLDialogElement>(null)
  const [end,reached]=useState(false)
  const [valid,enable]=useState(false)
  async function run(action:string,data:Record<string,unknown>={}){
    lock(true);fail('')
    try{
      const result=await configureCards(action,{...data,version:s?.version,index:s?.index})
      if(!result)return
      if('error' in result){fail(result.error||'Configuration indisponible');return}
      set(result)
      if(result.url){window.location.assign(result.url);return}
      if(action==='start'){
        reached(false)
        dialog.current?.showModal()
        const article=dialog.current?.querySelector('article')
        if(article){article.scrollTop=0;reached(article.clientHeight>=article.scrollHeight)}
      }else dialog.current?.close()
    }catch{fail('Configuration temporairement indisponible.')}
    finally{lock(false)}
  }
  useEffect(()=>{
    let active=true
    void configureCards().then(result=>{
      if(!active||!result)return
      if('error' in result)fail(result.error||'Configuration indisponible')
      else set(result)
    }).catch(()=>{if(active)fail('Configuration temporairement indisponible.')})
    return()=>{active=false}
  },[])
  if(!s)return null
  const section=s.sections[s.index]
  const btn='rounded-md bg-orange-500 px-4 py-2 font-semibold text-black disabled:opacity-40'
  return <div className="space-y-3 border-t border-white/10 p-5 text-sm text-white">
    <h3 className="font-bold">Kobara Payments · {s.country} · {s.mode==='test'?'Test':'Production'}</h3>
    <p>Carte et portefeuilles via Stripe · 3,5 % + 0,80 USD</p>
    {s.usesConnect&&<div className="space-y-2">
      {s.linked&&<><p>Encaissements : {s.charges?'actifs':'à vérifier'} · Virements : {s.payouts?'actifs':'à vérifier'}</p>
        {s.requirements&&<p>À compléter sur Stripe : {s.requirements}</p>}
        <button type="button" disabled={busy} className="mr-3 underline" onClick={()=>run('disconnect')}>Désactiver la connexion dans Kobara</button></>}
      {s.status==='approved'&&<button type="button" disabled={busy} className={btn} onClick={()=>run('connect')}>{s.linked?'Actualiser Stripe':'Reconnecter Stripe'}</button>}
    </div>}
    {s.status==='draft' ? section ? <>
      <progress value={s.index} max={s.sections.length}/> {s.index}/{s.sections.length} sections validées
      <div><button type="button" className={btn} disabled={busy} onClick={()=>run('start')}>Lire les conditions</button></div>
      <dialog ref={dialog} className="m-auto w-[92%] max-w-md space-y-4 rounded-lg bg-slate-900 p-6 text-white backdrop:bg-black/70">
        <button type="button" className="float-right" onClick={()=>dialog.current?.close()}>Fermer</button>
        <h3 className="font-bold">{section[0]}</h3>
        <article tabIndex={0} className="max-h-[30vh] overflow-auto" onScroll={({currentTarget:a})=>reached(a.scrollTop+a.clientHeight>=a.scrollHeight-2)}>{section[1]}</article>
        <p>{section[2]}</p>
        {[true,false].map(answer=><button type="button" key={String(answer)} className={btn+' mr-3'} disabled={busy||!end} onClick={()=>run('read',{answer,end})}>{answer?'Oui':'Non'}</button>)}
        <p role="alert">{error}</p>
      </dialog>
    </>:<form className="grid gap-3 [&_input]:bg-transparent" onInput={e=>enable(e.currentTarget.checkValidity())} onSubmit={e=>{
      e.preventDefault()
      const f=new FormData(e.currentTarget)
      void run('submit',{mode:f.get('mode'),shop:f.get('shop'),domains:f.get('domains'),activity:f.get('activity'),accept:f.has('accept')})
    }}>
      <select aria-label="Compte de paiement" name="mode" className="bg-slate-900 p-2"><option value="kobara">Continuer avec Kobara</option>{s.country==='US'&&<option value="connect">Connecter Stripe</option>}</select>
      <input name="shop" type="url" required pattern="https://.+" maxLength={500} placeholder="https://votre-boutique.com" className="rounded border p-2"/>
      <label className="grid gap-2">Domaines de paiement autorisés
        <textarea name="domains" maxLength={3000} placeholder="https://boutique.example.com" className="rounded border bg-transparent p-2"/>
        <span className="text-xs text-slate-400">Une adresse HTTPS par ligne, sans chemin. Le domaine de votre boutique est inclus. Les domaines seront examinés avec votre demande.</span>
      </label>
      <textarea name="activity" required minLength={20} maxLength={1500} placeholder="Décrivez votre activité (20 caractères minimum)" className="rounded border bg-transparent p-2"/>
      <label><input name="accept" required type="checkbox"/> J’accepte les conditions, le tarif et les règles de litige ({s.version}).</label>
      <button className={btn} disabled={!valid||busy}>Envoyer ma demande</button>
    </form>:s.status==='pending'&&s.connect?<button type="button" disabled={busy} className={btn} onClick={()=>run('connect')}>Connecter ou vérifier Stripe</button>:<p>{s.status==='approved'?'Demande approuvée':s.status==='pending'?'En attente de validation':'Paiements suspendus'}</p>}
    {error&&<p role="alert">{error}</p>}
    {!!s.origins.length&&<div><h4 className="font-semibold">Domaines déclarés</h4><ul>{s.origins.map((origin:string)=><li key={origin} className="[overflow-wrap:anywhere]">{origin}</li>)}</ul></div>}
    {s.status==='approved'&&<form className="grid min-w-0 gap-2" onSubmit={e=>{
      e.preventDefault();void run('domains',{domains:new FormData(e.currentTarget).get('domains')})
    }}>
      <label htmlFor="card-checkout-domains">Modifier les domaines autorisés</label>
      <textarea id="card-checkout-domains" name="domains" required maxLength={3000} defaultValue={s.origins.join('\n')} className="w-full min-w-0 scroll-mt-24 rounded border bg-transparent p-2"/>
      <p className="text-xs text-slate-400">La modification soumet à nouveau la configuration carte à validation.</p>
      <button className={btn+' min-h-11 scroll-mt-24 whitespace-normal text-center leading-snug'} disabled={busy}>Demander la validation des domaines</button>
    </form>}
  </div>
}
