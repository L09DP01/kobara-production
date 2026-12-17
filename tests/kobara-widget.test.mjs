import {readFileSync,existsSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
import {test} from 'node:test'
test('widget: keep local providers outside the card widget',()=>{
  const root=node()
  render('',false)(root,{...payment,available_methods:['card','moncash','natcash']})
  const links=root.children[0].children
  assert.deepEqual(links.map(a=>new URL(a.href).searchParams.get('method')),['card'])
})

function node(){
  return {style:{},children:[],setAttribute(){},replaceChildren(){this.children=[]},
    get childElementCount(){return this.children.length},append(child){this.children.push(child)}}
}
const source=readFileSync(new URL('../public/kobara-checkout.js',import.meta.url),'utf8')
function render(userAgent,apple){
  const window={ApplePaySession:{canMakePayments:()=>apple}}
  runInNewContext(source,{window,document:{createElement:node},URL,navigator:{userAgent}})
  return window.KobaraCheckout.mount
}
const payment={id:'order',checkout_url:'https://pay.kobara.app/checkout/order?method=card',available_methods:['card','paypal','apple_pay','google_pay']}
test('widget: one checkout, method-specific links and shipped logos',()=>{
  const root=node()
  render('iPhone',true)(root,payment)
  const links=root.children[0].children
  assert.deepEqual(links.map(a=>a.href),['card','apple_pay','paypal'].map(m=>'https://pay.kobara.app/checkout/order?method='+m))
  assert.equal(links[0].children[0].children.length,3)
  for(const link of links)for(const image of link.children[0].children)assert.ok(existsSync('public'+new URL(image.src).pathname))
  render('Android',false)(root,{...payment,available_methods:['google_pay','apple_pay']})
  assert.equal(root.children[0].children.length,1)
  assert.match(root.children[0].children[0].href,/method=google_pay$/)
})
test('widget: refuse foreign origins, mismatched references and unknown methods',()=>{
  const root=node()
  for(const checkout_url of ['https://pay.kobara.app.example/checkout/order','https://pay.kobara.app/checkout/other','javascript:alert(1)']){
    assert.throws(()=>render('',false)(root,{...payment,checkout_url}))
  }
  assert.throws(()=>render('',false)(root,{...payment,available_methods:['invalid']}))
  assert.equal(root.children.length,0)
})

test('widget: estimate in HTG, fallback to PayPal, no phantom methods',()=>{
  const root=node(), mount=render('iPhone',false)
  const quote={...payment,currency:'HTG',amount:1500,estimated_amount_usd:10.5}
  mount(root,{...quote,available_methods:['paypal','apple_pay']})
  const [total,link]=root.children[0].children
  assert.match(total.textContent,/10\.50 USD/)
  assert.match(link.href,/method=paypal$/)
  assert.throws(()=>mount(root,{...quote,available_methods:['apple_pay']}))
  assert.equal(root.children.length,0)
})
