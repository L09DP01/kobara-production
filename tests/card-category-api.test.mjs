// Executes the real Stripe route with isolated adapters; all financial writes are forbidden.
import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {webcrypto} from 'node:crypto';

test('group quote exposes only authorized options and cannot authorize a disabled card',async()=>{
  const fixture={enabled:{card:false,apple_pay:true,google_pay:false},writes:0,
    payment:{id:'10000000-0000-4000-8000-000000000001',provider:'carte',status:'pending',environment:'test',paypal_order_id:null,
      merchant_id:'fixture',merchants:{business_name:'Fixture'},currency:'USD',amount:10,expires_at:new Date(Date.now()+60000).toISOString(),stripe_locked:false}};
  const stubs={
    '@/utils/supabase/admin':`export function createAdminClient(){return {from(){const q={select(){return q},eq(){return q},in(){return q},is(){return q},maybeSingle:async()=>({data:globalThis.fixture.payment}),update(){globalThis.fixture.writes++;throw Error('Financial writes forbidden')}};return q}}}`,
    '@/lib/server/payments/stripe':`export class MarketplacePendingError extends Error{};export const approvedCardAccount=async()=>({mode:'kobara'});export const stripeClient=()=>({pk:'fixture',mode:'test',stripe:{paymentIntents:{create(){throw Error('Provider calls forbidden')},retrieve(){throw Error('Provider calls forbidden')}}}});`,
    '@/lib/server/payments/merchant-payment-methods':`export const getMerchantPaymentMethodState=async()=>({enabled:globalThis.fixture.enabled});`,
    '@/lib/server/payments/gateway':`export const getPaymentProviderConfig=async()=>({paypal_htg_per_usd:130});`,
    '@/lib/server/runtime-env':`export const getRuntimeEnvironmentValue=()=>'';`,
    '@/lib/server/security/rate-limit':`export const getClientIp=()=>'';export const paymentsLimiter={limit:async()=>({success:true})};`,
  };
  const built=await build({entryPoints:['src/app/api/payments/stripe/route.ts'],bundle:true,write:false,platform:'node',format:'cjs',plugins:[{
    name:'isolated-adapters',setup(b){b.onResolve({filter:/.*/},args=>Object.hasOwn(stubs,args.path)?{path:args.path,namespace:'fixture'}:undefined);
      b.onLoad({filter:/.*/,namespace:'fixture'},args=>({contents:stubs[args.path],loader:'js'}));}
  }]});
  const context={fixture,module:{exports:{}},exports:{},require:createRequire(import.meta.url),process:{env:{}},URL,Request,Response,crypto:webcrypto,console:{warn(){},error(){},log(){}}};
  vm.runInNewContext(new TextDecoder().decode(built.outputFiles[0].contents),context);
  const request=body=>context.module.exports.POST(new Request('https://kobara.app/api/payments/stripe',{method:'POST',headers:{Origin:'https://kobara.app','Content-Type':'application/json'},body:JSON.stringify({paymentId:fixture.payment.id,...body})}));
  const quote=await request({method:'card_group',quote:true});assert.equal(quote.status,200);
  assert.deepEqual((await quote.json()).methods,['apple_pay']);
  assert.equal((await request({method:'card',expected:1000})).status,409);
  assert.equal((await request({method:'card_group',expected:1000})).status,409);
  fixture.payment.checkout_methods=['google_pay'];
  assert.equal((await request({method:'card_group',quote:true})).status,409);
  assert.equal(fixture.writes,0);
});
