import assert from 'node:assert/strict';
import { build } from 'esbuild';
import postcss from 'postcss';
import tailwind from '@tailwindcss/postcss';
import { mkdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'C:/Users/owner/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root = process.cwd();
const baseline = process.argv.includes('--baseline');
const stubs = {
  'next/link': 'export default function Link(props){return <a {...props}/>}',
  'next/navigation': 'export const usePathname=()=>location.pathname;export const useRouter=()=>({refresh(){}});',
  './actions': 'export const requestWithdrawal=()=>{throw Error("Unexpected write")};export const sendWithdrawalOtpAction=requestWithdrawal;',
  './b2b-actions': 'export const executeB2BTransfer=()=>{throw Error("Unexpected write")};',
  './CardSetup': 'export function CardSetup(){return null}',
  '../actions': 'export const updatePaymentMethodSetting=()=>{throw Error("Unexpected write")};export const updateMerchantCheckoutRate=async rate=>{window.savedCheckoutRate=rate;return {ok:true}};',
  '@/utils/supabase/auth-helper': `export async function getCurrentUserAndMerchant(){
    const data=[{id:'test-recent',currency:'USD',amount:1.2,net_amount:.36,status:'succeeded',environment:'live',created_at:new Date().toISOString(),provider:'stripe'}];
    return {userRole:'owner',merchant:{id:'fixture',business_name:'Boutique fixture'},supabase:{from(table){
      let isCount=false;const q={select(_,options){isCount=!!options?.head;return q},eq(){return q},in(){return q},gte(){return q},lte(){return q},order(){return q},limit(){return q},then(resolve){return Promise.resolve(isCount?{count:table==='payments'?1:0}:{data}).then(resolve)}};return q;
    }}};}`,
  '@/lib/server/payments/paypal': 'export const PayPalService={getMerchantUsdAccountState:async()=>({isEnabled:true,hasAccount:true,isActive:true,status:"active"})};',
  '@/lib/server/withdrawals/funds-availability': 'export const getMerchantFundsAvailability=async()=>({verified:true,totalBalance:123456789.12,withdrawableBalance:123456780.12,pendingReleaseBalance:9});',
  '@/lib/server/onboarding/merchant-setup': 'export async function getMerchantSetupGuide(){return {kycApproved:true}}',
  '@/components/dashboard/setup-guide': 'export function SetupGuide(){return null}',
  '@/app/dashboard/usd-account-actions': 'export async function createUsdAccountAction(){throw Error("Unexpected write")}',
  '@/lib/server/dashboard-finance': 'export async function readReportingPayments(){return [{currency:"USD",amount:1.2,net_amount:.36,status:"succeeded",environment:"live",created_at:new Date().toISOString()}]};export async function readRequestConversion(){return {total:512,confirmed:35}}',
};
for (const name of ['ProfileSettings','SecuritySettings','NotificationSettings','TeamSettings','PayoutSettings']) {
  stubs['./components/'+name] = 'export function '+name+'(){return <div>'+name+'</div>}';
}
const bundle = await build({
  bundle:true,write:false,format:'iife',platform:'browser',jsx:'automatic',define:{'process.env':'{}'},
  stdin:{loader:'tsx',resolveDir:root,contents:`
    import {useState} from 'react';
    import {createRoot} from 'react-dom/client';
    import DashboardPage from './src/app/dashboard/page';
    import {SettingsClient} from './src/app/dashboard/settings/settings-client';
    import {WithdrawalsClient} from './src/app/dashboard/withdrawals/withdrawals-client';
    import DashboardChart from './src/app/dashboard/analytics/DashboardChartWrapper';
    import {MobileSidebar, DesktopSidebar, MobileBottomNav} from './src/components/dashboard/sidebar';
    const merchant={business_name:'Boutique fixture',available_balance:150,withdrawable_balance:120,available_balance_usd:12};
    const enabled={card:true,apple_pay:true,google_pay:true,moncash:true,natcash:true,paypal:false};
    const paymentMethods={enabled,configured:enabled,eligible:{...enabled,paypal:true},paypalConfigured:false,checkoutExchange:{customRate:null,defaultRate:130}};
    const base={status:'succeeded',environment:'live',created_at:'2026-12-18T12:00:00Z'};
    function Fixture(){
      const [open,setOpen]=useState(false);
      return <><MobileSidebar isOpen={open} onClose={()=>setOpen(false)} kycApproved/><DesktopSidebar kycApproved/>
        <main className="min-w-0 px-4 pb-32 lg:ml-60">
          {location.pathname==='/dashboard/developers'?<h1>Intégration fixture</h1>:<>
            <SettingsClient user={{}} merchant={merchant} settings={{}} members={[]} paymentMethods={paymentMethods} kycApproved/>
            <WithdrawalsClient withdrawals={[]} merchant={merchant} usdAccountActive/>
            <DashboardChart environment="live" day="2026-12-18" payments={[{...base,currency:'USD',amount:1.2,net_amount:.36},{...base,currency:'HTG',amount:150,net_amount:148}]}/>
          </>}
        </main><MobileBottomNav onOpenMore={()=>setOpen(true)} kycApproved/></>;
    }
    const root=createRoot(document.getElementById('root'));
    if(location.pathname==='/homepage') DashboardPage().then(view=>root.render(<><main className="mx-auto min-w-0 max-w-[1440px] space-y-4 px-4 pb-32">{view}</main><MobileBottomNav kycApproved/></>));
    else root.render(<Fixture/>);
  `},
  plugins:[{name:'fixture-adapters',setup(build){
    if (baseline) build.onLoad({filter:/(settings-client|withdrawals-client|DashboardChartWrapper|RevenueChart|UsdAccountSection|dashboard[\\/]page)\.tsx$/},args=>{
      const file=path.relative(root,args.path).split(path.sep).join('/');
      return {contents:execFileSync('git',['show','HEAD:'+file],{encoding:'utf8'}),loader:'tsx',resolveDir:path.dirname(args.path)};
    });
    build.onResolve({filter:/.*/},args=>Object.hasOwn(stubs,args.path)?{path:args.path,namespace:'fixture'}:undefined);
    build.onLoad({filter:/.*/,namespace:'fixture'},args=>({contents:stubs[args.path],loader:'tsx',resolveDir:root}));
  }}],
});
const css = (await postcss([tailwind()]).process(await readFile('src/app/globals.css','utf8'),{from:path.join(root,'src/app/globals.css')})).css;
const browser = await chromium.launch({channel:'chrome',headless:true});
await mkdir('.next/dashboard-responsive',{recursive:true});
try {
  for (const width of baseline ? [320,390] : [320,360,375,390,393,414,430,768,1024,1440]) {
    const page = await browser.newPage({viewport:{width,height:900}});
    page.on('pageerror', error => console.error(error.message));
    await page.addInitScript({content:`addEventListener('DOMContentLoaded', () => {\n${bundle.outputFiles[0].text}\n});`});
    await page.route('https://fixture.invalid/**',route=>route.fulfill({contentType:'text/html',body:`<!doctype html><meta name="viewport" content="width=device-width"><style>${css}</style><body style="background:#07101D;color:white;font-family:Arial"><div id="root"></div></body>`}));
    await page.goto('https://fixture.invalid/');
    if (baseline) {
      await page.getByRole('heading',{name:'Retraits & Solde'}).waitFor();
      await page.screenshot({path:`.next/dashboard-responsive/before-${width}.png`,fullPage:true});
      await page.goto('https://fixture.invalid/homepage');
      await page.getByText('Solde total',{exact:true}).waitFor();
      await page.screenshot({path:`.next/dashboard-responsive/home-before-${width}.png`,fullPage:true});
      await page.close();
      continue;
    }
    const nav = page.getByRole('navigation',{name:'Sections des paramètres'});
    await nav.getByRole('button',{name:'Sécurité du compte'}).waitFor();
    const positions = await nav.getByRole('button').evaluateAll(buttons=>buttons.map(button=>{
      const box=button.getBoundingClientRect();return [box.x,box.y,box.right,button.scrollWidth,button.clientWidth];
    }));
    assert(positions.every((p,i)=>p[1]===positions[0][1] && p[3]<=p[4]+1 && (!i||p[0]>=positions[i-1][2])),`Tabs ${width}`);
    await nav.getByRole('button',{name:"Membres d'équipe"}).click();
    assert.equal(await nav.getByRole('button',{name:"Membres d'équipe"}).getAttribute('aria-current'),'true');
    const header = page.getByRole('heading',{name:'Retraits & Solde'}).locator('../..');
    const rect = await header.evaluate(node=>{
      const p=node.querySelector('p').getBoundingClientRect();const buttons=[...node.querySelectorAll('button')].map(b=>b.getBoundingClientRect());
      return {textWidth:p.width,headerWidth:node.clientWidth,pBottom:p.bottom,buttonTop:buttons[0].top};
    });
    if(width<1024){assert(rect.textWidth>=rect.headerWidth-1);assert(rect.pBottom<=rect.buttonTop);}
    await nav.getByRole('button',{name:'Moyens de paiement'}).click();
    assert.equal(await page.getByRole('switch',{name:'Activer PayPal'}).count(),0);
    await page.getByRole('radio',{name:'Taux personnalisé'}).check();
    await page.getByRole('spinbutton',{name:'HTG pour 1 USD'}).fill('150');
    await page.getByRole('button',{name:'Enregistrer le taux'}).click();
    await page.getByText('Taux enregistré pour les nouveaux paiements.').waitFor();
    assert.equal(await page.evaluate(()=>window.savedCheckoutRate),150);
    const toggle = page.getByRole('switch',{name:'Désactiver Apple Pay'});
    const switchSize = await toggle.evaluate(node => ({
      target: node.getBoundingClientRect().height,
      track: node.firstElementChild.getBoundingClientRect().height,
    }));
    assert(switchSize.target >= 44 && switchSize.track === 24, `Switch dimensions ${width}`);
    const overflow = await page.evaluate(() => {
      if (document.documentElement.scrollWidth <= innerWidth) return [];
      return [...document.querySelectorAll('body *')].filter(el => {
        const rect = el.getBoundingClientRect();
        return rect.width && rect.right > innerWidth && !el.closest('nav[aria-label="Sections des paramètres"]');
      }).slice(0, 12).map(el => [el.tagName, el.getAttribute('class'), Math.round(el.getBoundingClientRect().right)]);
    });
    assert.deepEqual(overflow, [], `Overflow ${width}`);
    await page.getByRole('group',{name:'Devise'}).getByRole('button',{name:'USD'}).click();
    await page.getByText(/0,36\sUSD/).waitFor();
    await page.getByRole('button',{name:'Volume brut'}).click();
    await page.getByText(/1,20\sUSD/).waitFor();
    if([320,390,1440].includes(width)) await page.screenshot({path:`.next/dashboard-responsive/after-${width}.png`,fullPage:true});
    if(width<1024) await page.getByRole('button',{name:'Ouvrir le menu complet'}).click();
    assert.equal(await page.getByRole('link',{name:'Widgets de paiement',exact:true}).getAttribute('href'),'/dashboard/developers/widgets');
    await page.getByRole('link',{name:'Intégration',exact:true}).click();
    assert.equal(new URL(page.url()).pathname,'/dashboard/developers');
    await page.reload();
    await page.getByRole('heading',{name:'Intégration fixture'}).waitFor();
    await page.goto('https://fixture.invalid/homepage');
    await page.getByText('Solde HTG',{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`Homepage overflow ${width}`);
    assert.equal(await page.getByRole('link',{name:'Journaux webhook'}).getAttribute('href'),'/dashboard/webhooks');
    assert.equal(await page.getByRole('link',{name:'Voir tout'}).getAttribute('href'),'/dashboard/payments');
    assert(await page.getByText(/0,36\sUSD/).count()>0);
    assert.equal(await page.getByText(/0,36\sHTG/).count(),0);
    if([320,390,1440].includes(width)) await page.screenshot({path:`.next/dashboard-responsive/home-after-${width}.png`,fullPage:true});
    await page.close();
    console.log(`PASS dashboard components ${width}px`);
  }
} finally { await browser.close(); }
