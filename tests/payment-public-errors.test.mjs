import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {paymentPublicMessage, PAYMENT_UNAVAILABLE,escapeTelegramText} from '../src/lib/payment-public-errors.ts';
import {getWithdrawalUserMessage} from '../src/lib/withdrawal-error-message.ts';
test('unknown server and provider messages are never displayed',()=>{
  for(const error of [new Error('DATABASE host=private password=secret'),{message:'nginx stack trace',code:'CONFIG'},'token=private',{code:'__proto__'},{code:'constructor'}]){
    assert.equal(paymentPublicMessage(error),PAYMENT_UNAVAILABLE);
  }
  assert.match(paymentPublicMessage({code:'card_declined',message:'private details'}),/refusé/);
});
test('withdrawal notifications never forward unknown short technical errors',()=>{
  const result=getWithdrawalUserMessage('secret_backend_failure');
  assert.doesNotMatch(result,/secret_backend_failure/);
  assert.equal(escapeTelegramText('<b>merchant</b> &'), '&lt;b&gt;merchant&lt;/b&gt; &amp;');
});
test('isolated modal uses a bounded message catalogue, not upstream message text',async()=>{
  const context={window:{}};
  vm.runInNewContext(await readFile('public/kobara-payment-errors.js','utf8'),context);
  const format=context.window.KobaraPaymentErrors.message;
  assert.equal(format({code:'DATABASE',message:'private'}),PAYMENT_UNAVAILABLE);
  assert.doesNotMatch(format({message:'<script>secret</script>'}),/secret|script/);
  assert.match(format({code:'incorrect_cvc'}),/code de sécurité/);
});
test('modal hides raw server payloads and clears URL credentials',async()=>{
  const nodes=new Map();
  const context={window:{},parent:{},URLSearchParams,AbortSignal,
    location:{pathname:'/api/checkout/modal/session',search:'?payment_intent_client_secret=private',hash:'#token='+('A'.repeat(43))+'&method=card'},
    history:{replaceState(_state,_title,url){context.cleaned=url;}},
    document:{readyState:'complete',getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',disabled:false});return nodes.get(id);}},
    fetch:async()=>({ok:false,status:503,json:async()=>({code:'DATABASE',error:'SECRET_INTERNAL_SQL_FAILURE'})})};
  vm.runInNewContext(await readFile('public/kobara-payment-errors.js','utf8'),context);
  vm.runInNewContext(await readFile('public/kobara-modal.js','utf8'),context);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(nodes.get('error').textContent,PAYMENT_UNAVAILABLE);
  assert.equal(context.cleaned,'/api/checkout/modal/session');
});
