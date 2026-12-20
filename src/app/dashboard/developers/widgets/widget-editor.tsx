'use client';
import {useState} from 'react';
import {ArrowUp,ArrowDown,Plus,Save} from 'lucide-react';
import {saveWidget} from './actions';
type Widget={id?:string;name:string;methods:string[];appearance:{color:string;borderRadius:number;theme:'light'|'dark';layout:'list'|'grid';language:'fr'|'en'|'ht'};active:boolean};
const names:Record<string,string>={card:'Carte bancaire',apple_pay:'Apple Pay',google_pay:'Google Pay',paypal:'PayPal',moncash:'MonCash',natcash:'NatCash'};
const fresh:Widget={name:'',methods:[],appearance:{color:'#ff6500',borderRadius:6,theme:'dark',layout:'list',language:'fr'},active:true};
export function WidgetEditor({widgets,enabled}:{widgets:Widget[];enabled:Record<string,boolean>}){
  const [value,set]=useState<Widget>(fresh),[message,notify]=useState(''),[busy,lock]=useState(false);
  const previewMethods=[...new Set(value.methods.map(method=>['card','apple_pay','google_pay'].includes(method)?'card':method))];
  function move(index:number,delta:number){const methods=[...value.methods];const next=index+delta;if(next<0||next>=methods.length)return;[methods[index],methods[next]]=[methods[next],methods[index]];set({...value,methods});}
  return <div className="space-y-6">
    <nav className="flex flex-wrap gap-3">{widgets.map(widget=><button type="button" key={widget.id} onClick={()=>set(widget)} className="underline">{widget.name}</button>)}<button type="button" title="Nouveau widget" aria-label="Nouveau widget" onClick={()=>set(fresh)}><Plus size={20}/></button></nav>
    <div className="grid gap-8 md:grid-cols-2"><form className="grid gap-4" onSubmit={async e=>{e.preventDefault();lock(true);try{const result=await saveWidget(value);notify(result.error||'Widget enregistré.');}catch{notify('Enregistrement indisponible.');}finally{lock(false);}}}>
      <label>Nom du widget<input required maxLength={100} value={value.name} onChange={e=>set({...value,name:e.target.value})} className="mt-1 w-full rounded border border-slate-600 bg-transparent p-2"/></label>
      {[{title:'Carte bancaire',methods:['card','apple_pay','google_pay']},{title:'Autres moyens',methods:['paypal','moncash','natcash']}].map(group=><fieldset key={group.title} className="space-y-2"><legend>{group.title}</legend>{group.methods.map(method=><label key={method} className="flex gap-2"><input type="checkbox" checked={value.methods.includes(method)} disabled={!enabled[method]} onChange={e=>set({...value,methods:e.target.checked?[...value.methods,method]:value.methods.filter(m=>m!==method)})}/>{method==='card'?'Cartes de débit et de crédit':names[method]}</label>)}</fieldset>)}
      <ol>{value.methods.map((method,i)=><li key={method} className="flex items-center gap-3 py-1"><span className="flex-1">{names[method]}</span><button type="button" title="Monter" aria-label={'Monter '+names[method]} onClick={()=>move(i,-1)}><ArrowUp size={16}/></button><button type="button" title="Descendre" aria-label={'Descendre '+names[method]} onClick={()=>move(i,1)}><ArrowDown size={16}/></button></li>)}</ol>
      <label className="flex justify-between">Couleur du widget<input type="color" value={value.appearance.color} onChange={e=>set({...value,appearance:{...value.appearance,color:e.target.value}})}/></label>
      <label>Arrondi<input type="range" min="0" max="8" value={value.appearance.borderRadius} onChange={e=>set({...value,appearance:{...value.appearance,borderRadius:Number(e.target.value)}})}/></label>
      <label>Apparence<select value={value.appearance.theme} onChange={e=>set({...value,appearance:{...value.appearance,theme:e.target.value as 'dark'|'light'}})} className="ml-3 bg-slate-900"><option value="dark">Sombre</option><option value="light">Claire</option></select></label>
      <label>Disposition<select value={value.appearance.layout} onChange={e=>set({...value,appearance:{...value.appearance,layout:e.target.value as 'list'|'grid'}})} className="ml-3 bg-slate-900"><option value="list">Liste</option><option value="grid">Grille</option></select></label>
      <label className="flex gap-2"><input type="checkbox" checked={value.active} onChange={e=>set({...value,active:e.target.checked})}/>Actif</label>
      <button disabled={busy} className="flex items-center justify-center gap-2 rounded bg-orange-500 p-3 font-bold text-black"><Save size={18}/>Enregistrer</button>
      <p role="status">{message}</p>{value.id&&<p className="break-all text-sm">Identifiant public : {value.id}</p>}
    </form><section className="space-y-5"><h2 className="font-semibold">Aperçu du widget</h2><div className={'grid gap-3 p-4 '+(value.appearance.layout==='grid'?'grid-cols-2':'')} style={{background:value.appearance.theme==='dark'?'#101827':'#fff',color:value.appearance.theme==='dark'?'#fff':'#101827'}}>{previewMethods.map(method=><div key={method} style={{border:'1px solid '+value.appearance.color,borderRadius:value.appearance.borderRadius,padding:14}}>{names[method]}</div>)}</div>
      <h2 className="font-semibold">Modal officiel Kobara · aperçu non interactif</h2><div className="space-y-4 rounded-md bg-[#101827] p-6 text-white"><strong>KOBARA</strong><h3>Paiement sécurisé</h3><p>Marchand · Référence de commande</p><div className="border-y border-slate-600 py-4">Formulaire hébergé par Kobara et Stripe</div><div className="rounded bg-orange-500 p-3 text-center font-semibold text-black">Payer maintenant</div><p className="text-center text-xs">Paiement sécurisé par Kobara</p></div>
    </section></div>
  </div>;
}
