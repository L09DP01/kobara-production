import test from 'node:test';
import assert from 'node:assert/strict';
import {authorizedCardOptions,cardCategoryAvailable} from '../src/lib/card-category.ts';
import {verifyCheckoutPayment} from '../src/lib/verify-checkout-payment.ts';
import {mountKobaraCardElements} from '../public/kobara-card-elements.mjs';

test('card category remains available for eligible wallet-only merchants',()=>{
  assert.equal(cardCategoryAvailable({card:false,apple_pay:true,google_pay:false},{apple_pay:true,google_pay:false}),true);
  assert.equal(cardCategoryAvailable({card:false,apple_pay:true,google_pay:false},{apple_pay:false,google_pay:true}),false);
  assert.equal(cardCategoryAvailable({card:true,apple_pay:false,google_pay:false},{apple_pay:false,google_pay:false}),true);
  assert.equal(cardCategoryAvailable({card:false,apple_pay:false,google_pay:false},{apple_pay:true,google_pay:true}),false);
});
test('individual permissions, session subsets and locked method remain enforced',()=>{
  assert.deepEqual(authorizedCardOptions({card:false,apple_pay:true,google_pay:true},['card','apple_pay']),['apple_pay']);
  assert.deepEqual(authorizedCardOptions({card:true,apple_pay:true,google_pay:true},null,'apple_pay'),['apple_pay']);
  assert.deepEqual(authorizedCardOptions({card:false,apple_pay:false,google_pay:false}),[]);
});
function fixture(methods){
  const created=[],ready=[],wallets=[],confirmed=[];
  const stripe={elements(options){assert.deepEqual(options.allowedPaymentMethodTypes,['card']);return {
    create(type,options){const handlers={};const item={type,options,handlers,on(event,callback){handlers[event]=callback;},mount(){},destroy(){item.destroyed=true;}};created.push(item);return item;},
  };}};
  const mounted=mountKobaraCardElements({stripe,amount:1000,methods,cardTarget:{},walletTarget:{},
    onReady:value=>ready.push(value),onWallets:value=>wallets.push(value),onConfirm:method=>confirmed.push(method),onError:()=>{}});
  return {mounted,created,ready,wallets,confirmed};
}
test('shared modal mounts ECE plus one expanded card form and waits for readiness',()=>{
  const f=fixture(['card','apple_pay']);
  assert.deepEqual(f.ready,[false]);assert.deepEqual(f.created.map(e=>e.type),['payment','expressCheckout']);
  const [card,wallet]=f.created;
  assert.equal(card.options.layout.defaultCollapsed,false);assert.equal(card.options.layout.radios,'never');
  assert.deepEqual(card.options.wallets,{applePay:'never',googlePay:'never',link:'never'});
  assert.equal(wallet.options.paymentMethods.applePay,'auto');assert.equal(wallet.options.paymentMethods.googlePay,'never');
  card.handlers.ready();assert.equal(f.ready.at(-1),true);
  wallet.handlers.ready({availablePaymentMethods:{applePay:true,googlePay:true}});
  assert.equal(f.wallets.at(-1).apple_pay,true);assert.equal(f.wallets.at(-1).google_pay,false);
  wallet.handlers.confirm({expressPaymentType:'google_pay'});assert.deepEqual(f.confirmed,[]);
  wallet.handlers.confirm({expressPaymentType:'apple_pay'});assert.deepEqual(f.confirmed,['apple_pay']);
  f.mounted.destroy();assert.equal(f.created.every(e=>e.destroyed),true);
});
test('wallet-only mode never mounts card fields, and unavailable wallets stay unavailable',()=>{
  const f=fixture(['google_pay']);assert.deepEqual(f.created.map(e=>e.type),['expressCheckout']);
  f.created[0].handlers.ready({availablePaymentMethods:null});
  assert.equal(f.wallets.at(-1).google_pay,false);assert.deepEqual(f.ready,[false]);
});
test('verification keeps uncertainty pending and only returns server-confirmed success',async()=>{
  const c=new AbortController();let calls=0;
  const request=async()=>{calls++;return {ok:true,json:async()=>({status:'processing'})};};
  assert.deepEqual(await verifyCheckoutPayment('fixture',c.signal,2,request,async()=>{}),{status:'pending'});assert.equal(calls,2);
  const confirmed=await verifyCheckoutPayment('fixture',c.signal,2,async()=>({ok:true,json:async()=>({status:'succeeded',redirectUrl:'/verified'})}),async()=>{});
  assert.deepEqual(confirmed,{status:'succeeded',redirectUrl:'/verified'});
});
