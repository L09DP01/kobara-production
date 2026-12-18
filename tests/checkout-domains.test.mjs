import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCheckoutDomains} from '../src/lib/checkout-domains.ts';
test('card application domains include the store, canonicalize and deduplicate',()=>{
  assert.deepEqual(parseCheckoutDomains('https://checkout.example\nhttps://shop.example/','https://shop.example/products'),['https://shop.example','https://checkout.example']);
});
test('domains reject wildcard, credentials, paths, non-HTTPS and excessive lists',()=>{
  for(const value of ['https://*.example','http://example.com','https://user@example.com','https://example.com/cart','https://example.com?x=1']){
    assert.throws(()=>parseCheckoutDomains(value,'https://shop.example'));
  }
  assert.throws(()=>parseCheckoutDomains(Array.from({length:11},(_,i)=>'https://shop'+i+'.example').join('\n'),'https://shop.example'));
});
