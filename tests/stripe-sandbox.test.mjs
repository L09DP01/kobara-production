import assert from 'node:assert/strict'
import test from 'node:test'
import Stripe from 'stripe'
import {randomUUID} from 'node:crypto'

test('Stripe Sandbox API: approval, idempotency and decline', {
  skip:process.env.RUN_STRIPE_SANDBOX!=='1' || !process.env.STRIPE_SECRET_KEY
    ? 'Requires explicit opt-in and Stripe test key' : false
},async()=>{
  const key=process.env.STRIPE_SECRET_KEY
  assert.ok(key.startsWith('sk_test_'),'Only sandbox keys are accepted')
  const stripe=new Stripe(key)
  const params={amount:500,currency:'usd',allowed_payment_method_types:['card'],confirm:true,
    payment_method:'pm_card_visa',return_url:'https://pay.kobara.app/'}
  const options={idempotencyKey:randomUUID()}
  const first=await stripe.paymentIntents.create(params,options)
  assert.equal(first.livemode,false)
  assert.equal(first.status,'succeeded')
  assert.equal(first.amount_received,params.amount)
  assert.equal((await stripe.paymentIntents.create(params,options)).id,first.id)
  await assert.rejects(stripe.paymentIntents.create({...params,payment_method:'pm_card_chargeDeclined'}),
    error=>error.code==='card_declined')
})
