import {createServer} from 'node:http'
import {randomUUID} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {profile,step,submit,approve,toggle,intent,check,confirm,terms,version} from './flow.mjs'

const base='http://127.0.0.1:4399'
const secret=process.env.STRIPE_SECRET_KEY
const pk=process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
const configured=secret?.startsWith('sk_test_') && pk?.startsWith('pk_test_')
const shops=new Map(['US','HT'].map(country=>[country,{
  merchant:profile(country),order:{id:randomUUID(),amount:10000,status:'pending'}
}]))
async function stripe(path,params,key) {
  check(configured,'Clés Stripe de test requises.')
  const res=await fetch('https://api.stripe.com/v1/'+path,{
    method:params?'POST':'GET',
    headers:{Authorization:'Bearer '+secret,...(key?{'Idempotency-Key':key}:{})},
    body:params?new URLSearchParams(params):undefined
  })
  const result=await res.json()
  check(res.ok && result.livemode!==true,'Stripe Sandbox : '+(result.error?.code || res.status))
  return result
}
createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  try{
    check(req.headers.host==='127.0.0.1:4399')
    const url=new URL(req.url,base)
    if(req.method==='GET' && ['/','/ui.js'].includes(url.pathname)){
      res.setHeader('Content-Type',url.pathname==='/'?'text/html; charset=utf-8':'text/javascript; charset=utf-8')
      return res.end(await readFile(new URL(url.pathname==='/'?'index.html':'ui.js',import.meta.url)))
    }
    check(req.method==='POST' && url.pathname==='/sandbox' && req.headers.origin===base && req.headers['content-type']==='application/json')
    let raw=''
    for await(const chunk of req.setEncoding('utf8')){raw+=chunk; check(raw.length<8192)}
    const d=JSON.parse(raw)
    check(shops.has(d.country))
    const {merchant:p,order}=shops.get(d.country)
    let extra={}
    switch(d.action){
      case 'state': break
      case 'start': case 'read': step(p,d);break
      case 'submit':submit(p,d);break
      case 'approve':approve(p);break
      case 'toggle':toggle(p,d.key);break
      case 'connect':{
        check(p.mode==='connect' && p.country==='US' && p.status==='pending')
        p.account??=(await stripe('accounts',{type:'standard',country:'US'},'account-'+order.id)).id
        const link=await stripe('account_links',{account:p.account,type:'account_onboarding',refresh_url:base+'/',return_url:base+'/'})
        extra.url=link.url
        break
      }
      case 'verify':{
        check(p.mode==='connect' && p.account)
        const account=await stripe('accounts/'+p.account)
        p.ready=account.charges_enabled && account.payouts_enabled && account.capabilities?.transfers==='active'
        check(p.ready,'Connexion Stripe incomplète.')
        break
      }
      case 'checkout':{
        check(p.methods.includes(d.key) && d.key!=='paypal')
        const pi=await stripe('payment_intents',intent(p,order),'payment-'+order.id)
        order.intent=pi.id
        extra={clientSecret:pi.client_secret,pk}
        break
      }
      case 'status':{
        check(order.intent)
        const pi=await stripe('payment_intents/'+order.intent)
        if(pi.status==='succeeded')confirm(order,{type:'payment_intent.succeeded',livemode:pi.livemode,data:{object:pi}})
        break
      }
      default:throw Error('Action inconnue')
    }
    res.setHeader('Content-Type','application/json')
    res.end(JSON.stringify({p,order,version,terms:terms.map(t=>t.slice(0,3)),configured:!!configured,...extra}))
  }catch(e){res.writeHead(400);res.end(JSON.stringify({error:e.message}))}
}).listen(4399,'127.0.0.1',()=>console.log(base))
