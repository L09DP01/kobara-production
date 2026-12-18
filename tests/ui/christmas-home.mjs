import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('C:/Users/owner/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const browser=await chromium.launch({headless:true,channel:'chrome'});
await mkdir('.next/christmas-preview',{recursive:true});
try{
  for(const [name,viewport,language] of [
    ['desktop',{width:1280,height:900},'en'],
    ['mobile',{width:390,height:844},'fr'],
  ]){
    const page=await browser.newPage({viewport});
    await page.addInitScript(language=>localStorage.setItem('kbr_lang',language),language);
    await page.goto('http://localhost:3218',{waitUntil:'domcontentloaded',timeout:120000});
    await page.getByRole('heading',{level:1}).waitFor();
    const assets=page.locator('img[src*="christmas-"]');
    await assets.first().waitFor({state:'attached'});
    await page.waitForFunction(()=>Array.from(document.querySelectorAll('img[src*="christmas-"]')).every(img=>img.complete&&img.naturalWidth>0));
    assert.equal(await assets.count(),2);
    await page.getByText('Paiement confirmé',{exact:true}).first().waitFor({timeout:15000});
    await page.screenshot({path:'.next/christmas-preview/'+name+'.png'});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
    assert.equal(await page.getByRole('heading',{level:1}).count(),1);
    assert.equal(await page.locator('main > section').first().locator('a[href="/register"]').isVisible(),true);
    const order=await page.locator('#payment-integration-guides').evaluate(element=>({
      afterSecurity:element.previousElementSibling?.id==='security',
      beforeCta:element.nextElementSibling?.querySelector('h2')?.textContent?.includes('Prêt à accepter'),
    }));
    assert.equal(order.afterSecurity,true);assert.equal(order.beforeCta,true);
    await page.locator('#payment-integration-guides').evaluate(element=>element.scrollIntoView({block:'start'}));
    await page.waitForFunction(()=>Math.abs(document.querySelector('#payment-integration-guides').getBoundingClientRect().top)<2);
    await page.screenshot({path:'.next/christmas-preview/guides-'+name+'.png'});
    console.log('PASS Christmas assets, original payment animation, no horizontal overflow: '+name);
    await page.close();
  }
}finally{await browser.close();}
