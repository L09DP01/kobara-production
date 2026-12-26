// Real checkout components and shared runtime; Stripe/network fixtures only, no financial operations.
import {build} from 'esbuild';
import postcss from 'postcss';
import tailwind from '@tailwindcss/postcss';
import {readFile,mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('C:/Users/owner/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=process.cwd();
const paypal=`export function PayPalExpandedCheckout(){return <div>Parcours PayPal conservé</div>}`;
const stubs={
  'next/image':`export default function Image({fill,priority,...props}){return <img {...props}/>}`,
  '@stripe/stripe-js':`export const loadStripe=async()=>window.fixtureStripe;`,
  '@/app/pay/checkout/[paymentId]/PayPalExpandedCheckout':paypal,'./PayPalExpandedCheckout':paypal,
  './actions':`export async function processUnifiedCheckout(form){if(form.get('provider')==='paypal')return {redirectUrl:'https://www.paypal.com/checkoutnow?token=FIXTURE'};throw Error('Unexpected redirect provider');}`,
};
const result=await build({stdin:{loader:'tsx',resolveDir:root,contents:`
  import React from 'react';import {createRoot} from 'react-dom/client';
  import PaymentForm from './src/components/payments/PaymentFormClient';
  import {CheckoutFormClient} from './src/app/pay/checkout/[paymentId]/CheckoutFormClient';
  const enabled=window.fixtureEnabled;
  const config={active_provider:'paym',paym_moncash_web:true,paym_natcash_web:true};
  const wallets={pk:'fixture-public-identifier',amount:1000,apple_pay:enabled.apple_pay,google_pay:enabled.google_pay};
  createRoot(document.getElementById('root')).render(<main className="mx-auto max-w-xl p-4 text-white">
    <h1>Test de composants sans paiement</h1>
    {window.fixtureView==='link'?<PaymentForm link={{id:'fixture-link',merchant_id:'fixture-merchant',amount:1300}}
      processPaymentAction={async form=>{window.fixtureProvider=form.get('provider');return form.get('provider')==='paypal'?{redirectUrl:'https://www.paypal.com/checkoutnow?token=FIXTURE'}:{paymentId:'fixture-payment'}}}
      providerConfig={config} transactionFeePercent={0} allowCardPayment enabledPaymentMethods={enabled} wallets={wallets}/>:
      <CheckoutFormClient paymentId="fixture-payment" config={config} allowCardPayment enabledPaymentMethods={enabled} wallets={wallets}/>}
  </main>);`},bundle:true,write:false,format:'iife',platform:'browser',jsx:'automatic',tsconfig:path.join(root,'tsconfig.json'),plugins:[{
    name:'fixture-adapters',setup(b){b.onResolve({filter:/.*/},args=>Object.hasOwn(stubs,args.path)?{path:args.path,namespace:'fixture'}:undefined);
      b.onLoad({filter:/.*/,namespace:'fixture'},args=>({contents:stubs[args.path],loader:'tsx',resolveDir:root}));}
  }]});
const script=new TextDecoder().decode(result.outputFiles[0].contents);
const css=(await postcss([tailwind()]).process(await readFile('src/app/globals.css','utf8'),{from:path.join(root,'src/app/globals.css')})).css;
const engine=await readFile('public/kobara-card-elements.mjs','utf8');
const browser=await chromium.launch({headless:true,channel:'chrome'});
await mkdir('.next/card-category',{recursive:true});
try{
  for(const width of [1280,390])for(const view of ['link','unified'])for(const scenario of ['all','apple-only','google-only','unavailable']){
    const enabled={card:scenario==='all',apple_pay:scenario!=='google-only',google_pay:scenario==='all'||scenario==='google-only',paypal:true,moncash:true,natcash:true,crypto:false};
    const available={apple_pay:scenario==='all'||scenario==='apple-only',google_pay:scenario==='google-only'};
    const page=await browser.newPage({viewport:{width,height:900}});const errors=[],requests=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(({enabled,available,view})=>{
      window.fixtureEnabled=enabled;window.fixtureAvailable=available;window.fixtureView=view;
      window.fixtureStripe={elements(){return {submit:async()=>({}),create(type,options){const handlers={};let node;
        return {on(event,fn){handlers[event]=fn;},mount(target){node=typeof target==='string'?document.querySelector(target):target;
          if(type==='payment'){node.textContent='Stripe Payment Element (fixture)';window.fixtureReady=()=>handlers.ready?.();}
          else{const wallets={applePay:available.apple_pay&&options.paymentMethods.applePay!=='never',googlePay:available.google_pay&&options.paymentMethods.googlePay!=='never'};
            for(const [wallet,method,title] of [['applePay','apple_pay','Apple Pay'],['googlePay','google_pay','Google Pay']])if(wallets[wallet]){
              const button=document.createElement('button');button.type='button';button.textContent=title;button.onclick=()=>handlers.confirm?.({expressPaymentType:method});node.append(button);}
            queueMicrotask(()=>handlers.ready?.({availablePaymentMethods:wallets}));}
        },destroy(){node?.replaceChildren();}};
      }};},confirmPayment:async()=>({})};
    },{enabled,available,view});
    await page.route('**/*',async route=>{
      const request=route.request(),url=new URL(request.url());
      if(url.pathname==='/fixture')return route.fulfill({contentType:'text/html',body:'<html><body style="background:#080e19"><div id="root"></div></body></html>'});
      if(url.pathname==='/kobara-card-elements.mjs')return route.fulfill({contentType:'application/javascript',body:engine});
      if(url.pathname==='/api/payments/stripe'){
        const body=request.postDataJSON();requests.push(body);
        return route.fulfill({contentType:'application/json',body:JSON.stringify(body.quote?
          {pk:'fixture-public-identifier',amount:1000,methods:['card','apple_pay','google_pay'].filter(method=>enabled[method]),merchant:'Marchand fixture',reference:'REF-FIXTURE',original:1300,currency:'HTG'}:
          {clientSecret:'fixture-not-a-real-client-secret'})});
      }
      if(url.pathname.endsWith('/status'))return route.fulfill({contentType:'application/json',body:'{"status":"pending"}'});
      if(url.pathname==='/Icone.png'||url.pathname==='/moncash.png'||url.pathname==='/natcash.png'||url.pathname.startsWith('/payment-brands/')){
        return route.fulfill({contentType:url.pathname.endsWith('.svg')?'image/svg+xml':'image/png',body:await readFile('public'+url.pathname)});
      }
      await route.abort();
    });
    await page.goto('https://checkout.fixture/fixture');await page.addStyleTag({content:css});await page.addScriptTag({content:script});
    await page.waitForFunction(()=>document.querySelectorAll('input[type=radio]').length>=3);
    if(scenario==='unavailable'){
      await page.waitForTimeout(100);assert.equal(await page.getByText('Carte bancaire',{exact:true}).count(),0);
    }else{
      const card=page.getByText('Carte bancaire',{exact:true});await card.waitFor();await card.click();
      assert.equal(await page.locator('label').filter({hasText:/^Apple Pay$|^Google Pay$/}).count(),0);
      if(view==='link'){await page.locator('#customerName').fill('Client fixture');await page.locator('#customerEmail').fill('fixture@example.invalid');await page.locator('#customerPhone').fill('00000000');}
      await page.getByRole('button',{name:'Continuer avec Carte bancaire',exact:true}).click();
      const dialog=page.getByRole('dialog',{name:'Paiement par carte'});await dialog.waitFor();
      await dialog.getByText('Marchand fixture',{exact:true}).waitFor();
      if(scenario==='all'){
        const pay=dialog.getByRole('button',{name:/Payer maintenant/});assert.equal(await pay.isDisabled(),true);
        await dialog.getByText('Stripe Payment Element (fixture)',{exact:true}).waitFor();
        await page.evaluate(()=>window.fixtureReady());await page.waitForFunction(()=>!document.querySelector('dialog button[class*="bg-orange"]').disabled);
        assert.equal(await dialog.getByText('Ou payer par carte',{exact:true}).isVisible(),true);
        assert.equal(await dialog.getByRole('button',{name:'Google Pay',exact:true}).count(),0);
      }else{
        assert.equal(await dialog.getByRole('button',{name:/Payer maintenant/}).count(),0);
        assert.equal(await dialog.getByText('Stripe Payment Element (fixture)',{exact:true}).count(),0);
        await dialog.getByRole('button',{name:scenario==='apple-only'?'Apple Pay':'Google Pay',exact:true}).waitFor();
      }
      await page.screenshot({path:'.next/card-category/'+view+'-'+scenario+'-'+width+'.png'});
      if(scenario==='all'){
        await dialog.getByRole('button',{name:/Payer maintenant/}).click();await dialog.waitFor({state:'hidden'});
        assert.equal(page.url(),'https://checkout.fixture/fixture');
        assert.equal(requests.at(-1).method,'card');
        assert.equal(await page.getByText('Vérification du paiement en cours…',{exact:true}).isVisible(),true);
      }else{
        await dialog.getByRole('button',{name:scenario==='apple-only'?'Apple Pay':'Google Pay',exact:true}).click();await dialog.waitFor({state:'hidden'});
        assert.equal(requests.at(-1).method,scenario==='apple-only'?'apple_pay':'google_pay');
      }
    }
    if(scenario==='unavailable'){
      await page.route('https://www.paypal.com/**',route=>route.fulfill({contentType:'text/html',body:'<html>Redirect fixture</html>'}));
      await page.getByText('PayPal',{exact:true}).click();
      if(view==='link'){await page.locator('#customerName').fill('Client fixture');await page.locator('#customerEmail').fill('fixture@example.invalid');await page.locator('#customerPhone').fill('00000000');}
      await page.locator('form button[type=submit]').click();
      await page.waitForURL('https://www.paypal.com/checkoutnow?token=FIXTURE');
      assert.equal(requests.length,0,'PayPal must not initialize Stripe');
    }
    assert.deepEqual(errors,[]);await page.close();
    console.log('PASS actual '+view+' grouping/modal/readiness/pending: '+scenario+' '+width);
  }
}finally{await browser.close();}
