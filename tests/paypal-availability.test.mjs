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
