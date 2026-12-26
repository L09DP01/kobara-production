import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const stubs={
  'server-only':'',
  '@/utils/supabase/admin':'export const createAdminClient=()=>{throw Error("Unexpected database access")}',
  './gateway':'export const getPaymentProviderConfig=()=>({})',
  '@/lib/server/runtime-env':'export const getRuntimeEnvironmentValue=name=>globalThis.fixtureEnv[name]||""',
};
const result=await build({entryPoints:['src/lib/server/payments/paypal.ts'],bundle:true,write:false,format:'cjs',platform:'node',
  plugins:[{name:'fixture',setup(b){
    b.onResolve({filter:/.*/},args=>Object.hasOwn(stubs,args.path)?{path:args.path,namespace:'fixture'}:undefined);
    b.onLoad({filter:/.*/,namespace:'fixture'},args=>({contents:stubs[args.path],loader:'js'}));
  }}]});
test('PayPal stays hidden until both credentials and the live official URL are present',()=>{
  const env={PAYPAL_API_URL:'https://api-m.paypal.com'};
  const context={module:{exports:{}},exports:{},require:createRequire(import.meta.url),fixtureEnv:env};
  vm.runInNewContext(result.outputFiles[0].text,context);
  const configured=context.module.exports.isPayPalCheckoutConfigured;
  assert.equal(configured(),false);
  env.PAYPAL_CLIENT_ID='fixture-id';
  assert.equal(configured(),false);
  env.PAYPAL_CLIENT_SECRET='fixture-secret';
  assert.equal(configured(),true);
  env.PAYPAL_API_URL='https://api-m.sandbox.paypal.com';
  assert.equal(configured(),false);
  env.PAYPAL_API_URL='https://invalid.example';
  assert.equal(configured(),false);
});

test('PayPal approval URL must come from the official host and match the created order',()=>{
  const context={module:{exports:{}},exports:{},require:createRequire(import.meta.url),fixtureEnv:{},URL};
  vm.runInNewContext(result.outputFiles[0].text,context);
  const {PayPalService}=context.module.exports;
  const valid='https://www.paypal.com/checkoutnow?token=ORDER123';
  assert.equal(PayPalService.validateApprovalUrl(valid,'ORDER123'),valid);
  for(const url of [undefined,'https://api-m.paypal.com/checkoutnow?token=ORDER123','https://www.paypal.com.evil.example/checkoutnow?token=ORDER123','https://www.paypal.com/checkoutnow?token=OTHER']){
    assert.throws(()=>PayPalService.validateApprovalUrl(url,'ORDER123'));
  }
});

test('Orders API sends a USD capture order and returns the provider approval URL without inventing one',async()=>{
  const requests=[];
  let approval='https://www.paypal.com/checkoutnow?token=ORDER123';
  const context={module:{exports:{}},exports:{},require:createRequire(import.meta.url),fixtureEnv:{PAYPAL_API_URL:'https://api-m.paypal.com'},URL,process,console,
    fetch:async(url,options)=>{
      requests.push({url,options});
      return {ok:true,json:async()=>({id:'ORDER123',links:approval?[{rel:'approve',href:approval}]:[]})};
    }};
  vm.runInNewContext(result.outputFiles[0].text,context);
  const {PayPalService}=context.module.exports;
  PayPalService.getAccessToken=async()=> 'fixture-token';
  const input={amountUsd:10,reference:'ORDER-1',paymentId:'00000000-0000-4000-8000-000000000001',returnUrl:'https://kobara.app/api/payments/paypal/return?payment_id=fixture'};
  const order=await PayPalService.createOrder(input);
  assert.equal(order.checkoutUrl,approval);
  assert.equal(requests[0].url,'https://api-m.paypal.com/v2/checkout/orders');
  const body=JSON.parse(requests[0].options.body);
  assert.equal(body.intent,'CAPTURE');
  assert.equal(body.purchase_units[0].amount.value,'10.00');
  assert.equal(body.purchase_units[0].amount.currency_code,'USD');
  assert.equal(body.application_context.return_url,input.returnUrl);
  assert.equal(await PayPalService.getApprovalUrl('ORDER123'),approval);
  approval=null;
  await assert.rejects(PayPalService.createOrder(input),/Lien PayPal indisponible/);
  assert.equal(requests[0].options.headers['PayPal-Request-Id'],requests[2].options.headers['PayPal-Request-Id']);
});
