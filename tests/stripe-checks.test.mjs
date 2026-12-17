import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import Stripe from 'stripe'
import {credentialMode,validStripeKeys,cardFee,verifyStripeEvent,matchesPayment} from '../src/lib/stripe-checks.ts'

test('Stripe: derive environment only from paired keys and validate fee overrides',()=>{
 for(const mode of ['test','live']){
   const key='sk_'+mode+'_'+randomUUID()
   assert.equal(credentialMode(key,'pk_'+mode+'_'+randomUUID()),mode)
   assert.equal(credentialMode(key,''),null)
   assert.equal(credentialMode(key,'pk_'+(mode==='live'?'test':'live')+'_'+randomUUID()),null)
 }
 assert.equal(cardFee(10000,210,50),260)
 assert.throws(()=>cardFee(10000,-1,50))
 assert.throws(()=>cardFee(10000,210,0.5))
})

test('Stripe: fail closed on mixed keys or missing webhook',()=>{
 const sk='sk_test_'+randomUUID(),pk='pk_test_'+randomUUID(),wh='whsec_'+randomUUID()
 assert.ok(validStripeKeys('test',sk,pk,wh))
 assert.equal(validStripeKeys('live',sk,pk,wh),false)
 assert.equal(validStripeKeys('test',sk,pk.replace('test','live'),wh),false)
 assert.equal(validStripeKeys('test',sk,pk,''),false)
})
test('Stripe: platform signature, body, age and environment',async()=>{
 const sdk=new Stripe(randomUUID())
 const secret=randomUUID()
 const body=JSON.stringify({id:randomUUID(),type:'payment_intent.succeeded',livemode:false})
 const sig=sdk.webhooks.generateTestHeaderString({payload:body,secret})
 assert.equal((await verifyStripeEvent(sdk,body,sig,secret,'test')).type,'payment_intent.succeeded')
 await assert.rejects(verifyStripeEvent(sdk,body+' ',sig,secret,'test'))
 await assert.rejects(verifyStripeEvent(sdk,body,sig,secret,'live'))
 const old=sdk.webhooks.generateTestHeaderString({payload:body,secret,timestamp:1})
 await assert.rejects(verifyStripeEvent(sdk,body,old,secret,'test'))
})
test('Stripe: fee in cents, exact settlement and Connect destination',()=>{
 assert.equal(cardFee(10000),430)
 assert.equal(cardFee(500),98)
 assert.throws(()=>cardFee(80))
 const p={amount_usd:100,fee_amount_usd:4.30,stripe_destination:'fixture'}
 const pi={status:'succeeded',currency:'usd',amount:10000,amount_received:10000,transfer_data:{destination:'fixture'},application_fee_amount:430}
 assert.ok(matchesPayment(pi,p))
 for(const diff of [{amount_received:9999},{currency:'htg'},{transfer_data:null},{application_fee_amount:431},{status:'processing'}])assert.equal(matchesPayment({...pi,...diff},p),false)
})
