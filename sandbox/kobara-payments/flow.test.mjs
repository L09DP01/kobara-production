import test from 'node:test'
import assert from 'node:assert/strict'
import {profile,step,submit,approve,toggle,intent,confirm,version,terms} from './flow.mjs'
const form={version,accept:true,shop:'https://shop.example',activity:'Vente de livres en ligne',mode:'kobara'}
function read(p){
  terms.forEach((t,index)=>{
    step(p,{version,index,action:'start'},index*60000)
    step(p,{version,index,action:'read',end:true,answer:t[3]},index*60000+59000)
  })
}
test('lecture séquentielle et compréhension',()=>{
 const p=profile('HT')
 assert.throws(()=>submit(p,form))
 const d={version,index:0,action:'read',end:true,answer:false}
 assert.throws(()=>step(p,d))
 step(p,{...d,action:'start'},0)
 assert.throws(()=>step(p,d,5))
 for(const patch of [{version:'old'},{index:1},{end:false},{answer:true}])assert.throws(()=>step(p,{...d,...patch},60000))
 assert.equal(p.progress.length,0)
})
test('HT : consentement, mode et approbation',()=>{
 const p=profile('HT')
 read(p)
 for(const patch of [{accept:false},{mode:'connect'},{version:'old'},{shop:'http://example.org'}])assert.throws(()=>submit(p,{...form,...patch}))
 submit(p,form)
 assert.throws(()=>toggle(p,'card'))
 approve(p)
 toggle(p,'card')
 assert.deepEqual(p.methods,['card'])
 toggle(p,'card')
 assert.deepEqual(p.methods,[])
})
test('US : compte Connect actif et commission incluse',()=>{
 const p=profile('US')
 read(p)
 submit(p,{...form,mode:'connect'})
 assert.throws(()=>approve(p))
 Object.assign(p,{account:'acct_fixture',ready:true})
 approve(p)
 toggle(p,'card')
 const params=intent(p,{status:'pending',amount:10000,id:'order'})
 assert.equal(params.application_fee_amount,430)
 assert.equal(params['transfer_data[destination]'],p.account)
})
test('statut, montant, devise, environnement et doublons',()=>{
 const order={id:'order',intent:'pi_fixture',amount:10000,status:'pending'}
 const pi={id:order.intent,amount_received:10000,status:'succeeded',currency:'usd',metadata:{kobara_id:'order'}}
 const event={livemode:false,type:'payment_intent.succeeded',data:{object:pi}}
 assert.throws(()=>confirm(order,{...event,livemode:true}))
 for(const patch of [{currency:'eur'},{amount_received:12},{status:'processing'},{id:'different'},{metadata:{}}])assert.throws(()=>confirm(order,{...event,data:{object:{...pi,...patch}}}))
 assert.equal(confirm(order,event),true)
 assert.equal(confirm(order,event),false)
})
