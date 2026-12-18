import Link from 'next/link'
import {requireAdmin} from '@/lib/auth/require-admin'
import {createAdminClient} from '@/utils/supabase/admin'
import {stripeMode} from '@/lib/server/payments/stripe'
import {reviewCards} from '@/app/dashboard/settings/cards'
import {pendingCount} from './queue'

const tabs={pending:'En attente',approved:'Approuvées',suspended:'Suspendues'}
export default async function Requests({searchParams}:{searchParams:Promise<{status?:string;page?:string}>}){
  await requireAdmin(['super_admin','operations'])
  const mode=stripeMode()
  if(!mode)return <p>Configurez KOBARA_STRIPE_MODE pour consulter les demandes USD.</p>
  const q=await searchParams
  const status=q.status==='approved'||q.status==='suspended'?q.status:'pending'
  const page=Math.max(1,Math.floor(Number(q.page)||1))
  const start=(page-1)*25
  const [{data,error,count},pending]=await Promise.all([
    createAdminClient().from('kobara_card_accounts')
      .select('merchant_id,revision,profile,merchants(business_name,kyc_status,status)',{count:'exact'})
      .eq('environment',mode).eq('profile->>status',status).order('merchant_id').range(start,start+24),
    pendingCount()
  ])
  return <main className="space-y-5 p-5 text-slate-100">
    <h1 className="text-xl font-bold">Demandes USD · {mode==='live'?'Production':'Test'}</h1>
    <nav className="flex flex-wrap gap-4">{Object.entries(tabs).map(([key,label])=>
      <Link key={key} className={status===key?'text-orange-400 underline':'text-slate-300'} href={'?status='+key}>{label} {key==='pending'&&pending!==-1?pending:''}</Link>)}</nav>
    {error?<p role="alert">Demandes indisponibles. Vérifiez la migration Kobara Payments.</p>:!data?.length?<p>Aucune demande.</p>:data.map(row=>{
      const merchant=Array.isArray(row.merchants)?row.merchants[0]:row.merchants
      const {merchant_id:id,revision,profile:p}=row
      const ready=merchant?.kyc_status==='approved'&&merchant?.status==='active'&&(p.mode!=='connect'||p.ready)
      return <article key={id} className="grid gap-3 border-t border-slate-700 py-4 md:grid-cols-[1fr_2fr_auto]">
        <div className="break-words"><strong>{merchant?.business_name}</strong><p>{p.country} · {p.mode}</p><p>KYC : {merchant?.kyc_status}</p></div>
        <div className="min-w-0 break-words"><a className="text-sky-300 underline" href={p.shop?.startsWith('https://')?p.shop:undefined} target="_blank" rel="noopener noreferrer">{p.shop}</a>
          <p>{p.activity}</p><h3 className="mt-2 font-semibold">Domaines demandés</h3><ul>{(Array.isArray(p.checkoutOrigins)?p.checkoutOrigins:[]).map((origin:string)=><li key={origin}>{origin}</li>)}</ul><small>Conditions {p.accepted?.version} · {p.progress?.length} sections · {new Date(p.accepted?.at).toLocaleString('fr-FR',{timeZone:'America/Port-au-Prince'})}</small></div>
        {status!=='suspended'&&<form action={async()=>{
          'use server'
          await reviewCards(id,revision,mode,status==='pending'?'approve':'suspend')
        }}>
          {status==='pending'&&<label className="block text-sm"><input type="checkbox" required/> Pays et activité vérifiés</label>}
          <button disabled={status==='pending'&&!ready} className="mt-2 rounded bg-orange-500 px-4 py-2 font-semibold text-black disabled:opacity-40">{status==='pending'?'Approuver':'Suspendre'}</button>
          {!ready&&status==='pending'&&<p>Compte ou connexion incomplet</p>}
        </form>}
      </article>
    })}
    <nav className="flex gap-4">{page>1&&<Link href={'?status='+status+'&page='+(page-1)}>Précédent</Link>}{(count??0)>start+25&&<Link href={'?status='+status+'&page='+(page+1)}>Suivant</Link>}</nav>
  </main>
}
