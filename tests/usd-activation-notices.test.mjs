import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const migration = readFileSync('supabase/migrations/20261219120000_usd_activation_notices.sql', 'utf8');

test('both activation transitions enqueue once, without granting browser access', () => {
  assert.match(migration, /merchant_id uuid primary key/);
  assert.match(migration, /email text not null unique/);
  assert.match(migration, /after insert or update of value on public\.system_settings/);
  assert.match(migration, /after update of paypal_enabled on public\.merchants/);
  assert.match(migration, /OLD\.value->'paypal_global_enabled' = 'true'/);
  assert.match(migration, /NEW\.paypal_enabled is not true/);
  assert.match(migration, /on conflict do nothing/);
  assert.match(migration, /for update of n skip locked/);
  assert.match(migration, /n\.state = 'pending'/);
  assert.match(migration, /shopify_review_mode is not true/);
  assert.match(migration, /revoke all on public\.usd_activation_notices from public, anon, authenticated/);
});

const built = await build({
  entryPoints: ['src/lib/server/messaging/usd-activation-notices.ts'],
  bundle: true, write: false, platform: 'node', format: 'cjs',
  plugins: [{name:'fixtures',setup(b){
    b.onResolve({filter:/^(server-only|@\/utils\/supabase\/admin|@\/lib\/server\/mail)$/}, args=>({path:args.path,namespace:'fixture'}));
    b.onLoad({filter:/.*/,namespace:'fixture'},args=>({contents:
      args.path === 'server-only' ? '' : args.path.endsWith('/admin') ? 'export const createAdminClient=()=>globalThis.fixture.db;' :
      'export const isEmailDeliveryConfigured=async()=>globalThis.fixture.configured; export const sendEmail=async input=>globalThis.fixture.send(input);',
      loader:'js'}));
  }}],
});

function fixture(configured = true, accepted = true) {
  const rows = [{merchant_id:'fixture-a', email:'merchant@example.invalid', business_name:'Fixture <shop>', state:'pending'}];
  const sends = [];
  const db = {
    rpc(){return {async maybeSingle(){const row=rows.find(x=>x.state==='pending');if(row)row.state='sending';return {data:row??null};}}},
    from(){return {update(values){let id;const q={eq(key,value){if(key==='merchant_id'){id=value;return q;} const row=rows.find(x=>x.merchant_id===id&&x.state===value);if(row)Object.assign(row,values);return Promise.resolve({error:null});}};return q;}};},
  };
  const context = {module:{exports:{}},exports:{},require,console,fixture:{configured,db,send:async input=>{sends.push(input);return {success:accepted};}}};
  vm.runInNewContext(built.outputFiles[0].text,context);
  return {run:context.module.exports.processUsdActivationNotices,rows,sends};
}

test('accepted notices use Kobara presentation and are never sent twice', async ()=>{
  const f=fixture();
  assert.equal((await f.run()).accepted,1);
  assert.equal((await f.run()).accepted,0);
  assert.equal(f.sends.length,1);
  assert.equal(f.rows[0].state,'accepted');
  assert.equal(f.sends[0].presentation.purpose,'classic');
  assert.match(f.sends[0].html,/Fixture &lt;shop&gt;/);
  assert.match(f.sends[0].text,/validation de votre demande/);
  assert.match(f.sends[0].idempotencyKey,/^usd-activation-/);
});

test('unconfigured mail leaves pending; ambiguous failure requires review rather than resend', async ()=>{
  const disabled=fixture(false);
  assert.equal((await disabled.run()).configured,false);
  assert.equal(disabled.rows[0].state,'pending');
  const f=fixture(true,false);
  assert.equal((await f.run()).review,1);
  assert.equal(f.rows[0].state,'review');
  await f.run();
  assert.equal(f.sends.length,1);
});
