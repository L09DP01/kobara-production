// Browser protocol fixtures only. No provider requests, charges or financial success simulation.
import {createRequire} from 'node:module';
import {readFile,mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('C:/Users/owner/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const sdk=await readFile('public/v1/kobara.js','utf8');
const browser=await chromium.launch({headless:true,channel:'chrome'});
const id='10000000-0000-4000-8000-000000000001';
try{
  for(const viewport of [{width:1280,height:900},{width:390,height:844}]){
    const page=await browser.newPage({viewport});
    await page.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.hostname==='merchant.example')return route.fulfill({contentType:'text/html',body:'<html><head><style>*{color:magenta}body{margin:20px}</style></head><body><h1>Boutique</h1><div id="widget"></div></body></html>'});
      if(url.hostname==='api.kobara.app'){
        const headers={'Access-Control-Allow-Origin':'https://merchant.example','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
        if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
        const data=url.pathname.endsWith('/confirm')&&route.request().postDataJSON().method==='paypal'
          ? {type:'redirect',url:'https://www.paypal.com/checkoutnow?token=PROTOCOL-FIXTURE',payment_id:id}
          : {id,payment_id:id,parent_origin:'https://merchant.example',status:'pending',amount:1300,currency:'HTG',payment_methods:['card','natcash','paypal'],order_reference:'PROTOCOL-FIXTURE'};
        return route.fulfill({contentType:'application/json',headers,body:JSON.stringify({data})});
      }
      if(url.hostname==='www.paypal.com')return route.fulfill({contentType:'text/html',body:'<html><body>Redirect protocol fixture</body></html>'});
      if(url.hostname==='kobara.app'&&['/payment-brands/visa.svg','/payment-brands/paypal.svg','/natcash.png'].includes(url.pathname))return route.fulfill({contentType:url.pathname.endsWith('.svg')?'image/svg+xml':'image/png',body:await readFile('public'+url.pathname)});
      if(url.hostname==='kobara.app')return route.fulfill({contentType:'text/html',headers:{'Content-Security-Policy':'frame-ancestors https://merchant.example'},body:'<html><body style="background:#101827;color:white;font:16px Arial"><strong>KOBARA</strong><p>Fixture de protocole sans paiement</p></body></html>'});
      throw Error('Unexpected network request: '+url.origin);
    });
    await page.goto('https://merchant.example');await page.addScriptTag({content:sdk});
    await page.evaluate(async id=>{
      window.events=[];
      window.kobara=Kobara.initialize({sessionId:id,clientToken:'A'.repeat(43)});
      for(const event of ['payment.succeeded','payment.processing','modal.opened','modal.closed'])kobara.on(event,()=>events.push(event));
      await kobara.widget.mount({container:'#widget'});
    },id);
    assert.equal(await page.locator('#widget button').count(),3);
    await page.locator('#widget button').first().click();
    await page.locator('dialog iframe').waitFor();
    await page.frameLocator('dialog iframe').locator('strong').waitFor();
    const frame=page.frames().find(f=>f.url().startsWith('https://kobara.app/'));
    assert.equal(await frame.locator('strong').innerText(),'KOBARA');
    assert.equal(await frame.locator('strong').evaluate(el=>getComputedStyle(el).color),'rgb(255, 255, 255)');
    await page.evaluate(id=>window.postMessage({source:'kobara',session_id:id,event:'authorization.completed'},location.origin),id);
    assert.equal(await page.locator('dialog').count(),1);
    await mkdir('.next/sdk-tests',{recursive:true});
    await page.screenshot({path:'.next/sdk-tests/modal-'+viewport.width+'.png'});
    await frame.evaluate(id=>parent.postMessage({source:'kobara',session_id:id,event:'modal.closed'},'https://merchant.example'),id);
    await page.waitForFunction(()=>window.events.includes('modal.closed'));
    assert.equal(await page.locator('dialog').count(),0);
    assert.equal(await page.evaluate(()=>events.includes('payment.succeeded')),false);
    await page.evaluate(()=>kobara.payments.start({method:'paypal'}));
    await page.waitForURL('https://www.paypal.com/checkoutnow?token=PROTOCOL-FIXTURE');
    await page.close();
    console.log('PASS SDK mounting, iframe isolation, message source validation, closure without success: '+viewport.width);
  }
}finally{await browser.close();}
