import assert from 'node:assert/strict';
import test from 'node:test';
import { checkoutAmountUsd, checkoutExchangeAudit, validCheckoutRate } from '../src/lib/checkout-exchange.ts';
import { withSettlementAuditMetadata } from '../src/lib/payment-settlement.ts';

const fx={htg_per_usd:150,source:'merchant',locked_at:'2026-12-19T12:00:00Z',amount_usd:10,
  original_quote:{amount:1500,fee_amount:58.5,net_amount:1441.5,currency:'HTG'}};
const payment={amount:1500,currency:'HTG',checkout_fx:fx};
test('custom checkout quote remains stable even when global rate changes',()=>{
  assert.equal(checkoutAmountUsd(payment,130),10);
  assert.equal(checkoutAmountUsd(payment,170),10);
  assert.equal(checkoutAmountUsd({amount:1300,currency:'HTG'},130),10);
  assert.equal(checkoutAmountUsd({amount:10,currency:'USD'},150),10);
  assert.equal(checkoutAmountUsd({...payment,paypal_order_id:'fixture',amount_usd:10},170),10);
  assert.throws(()=>checkoutAmountUsd({...payment,amount:1600},150),/CHECKOUT_FX_INVALID/);
});
test('only valid bounded numeric rates are accepted',()=>{
  for(const rate of [1,150,150.1234,1000])assert(validCheckoutRate(rate));
  for(const rate of [0,-1,1001,NaN,Infinity,'150',150.12345])assert(!validCheckoutRate(rate));
});
test('settlement audit overrides untrusted original quote with the database snapshot',()=>{
  const metadata=withSettlementAuditMetadata({...payment,metadata:{original_quote:{amount:1},exchange_rate:{htg_per_usd:1}}},'USD');
  assert.deepEqual(metadata.original_quote,fx.original_quote);
  assert.deepEqual(metadata.exchange_rate,checkoutExchangeAudit(payment,'USD'));
  assert.equal(checkoutExchangeAudit(payment,'HTG'),undefined);
});
