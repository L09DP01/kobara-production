import test from 'node:test';
import assert from 'node:assert/strict';
import {widgetSchema} from '../src/lib/widget-configuration.ts';
const value={name:'Boutique',methods:['card','natcash'],appearance:{color:'#ff6500',borderRadius:6,theme:'dark',layout:'list',language:'fr'},active:true};
test('widget configuration preserves explicit method ordering',()=>{
  assert.deepEqual(widgetSchema.parse(value).methods,['card','natcash']);
});
test('widget cannot supply modal branding, arbitrary CSS or duplicate methods',()=>{
  for(const input of [{...value,modal:{color:'#fff'}},{...value,methods:['card','card']},
    {...value,appearance:{...value.appearance,css:'body{display:none}'}},
    {...value,appearance:{...value.appearance,color:'url(javascript:alert(1))'}}]){
    assert.equal(widgetSchema.safeParse(input).success,false);
  }
});
