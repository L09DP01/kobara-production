import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const entry = await build({
  stdin: { contents: "export * from './src/lib/server/openai'; export * from './src/lib/server/sms/natcash-parser'; export * from './src/lib/server/kyc/document-review';", resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, write: false, platform: 'node', format: 'cjs',
  plugins: [{ name: 'fixture', setup(b) {
    b.onResolve({ filter: /^(server-only|\.\/runtime-env)$/ }, a => ({ path: a.path, namespace: 'fixture' }));
    b.onLoad({ filter: /.*/, namespace: 'fixture' }, a => ({
      contents: a.path === 'server-only' ? '' : 'export const getRuntimeEnvironmentValue = name => globalThis.fixtureEnv[name] || "";', loader: 'js',
    }));
  }}],
});

function fixture(response) {
  const requests = [];
  const context = { module: { exports: {} }, exports: {}, require, Buffer, AbortSignal, Blob, Uint8Array,
    console: { error() {}, warn() {} }, fixtureEnv: { OPENAI_API_KEY: 'fixture-only' },
    fetch: async (url, options) => { requests.push({ url, body: JSON.parse(options.body), headers: options.headers }); return Response.json(response); } };
  vm.runInNewContext(entry.outputFiles[0].text, context);
  return { api: context.module.exports, requests, env: context.fixtureEnv };
}
const completion = text => ({ status: 'completed', output: [{ type: 'reasoning' }, { type: 'message', content: [{ type: 'output_text', text }] }] });

test('every service model resolves override, global and configured fallback', () => {
  const { api, env } = fixture(completion('OK'));
  for (const name of ['DOCS_AI_MODEL','SUPPORT_AI_MODEL','WHATSAPP_AI_MODEL','TELEGRAM_AI_MODEL','CGU_ANALYSIS_MODEL','COMPLIANCE_AI_MODEL','PROMOTION_AI_MODEL','LOG_DIAGNOSTIC_AI_MODEL','NATCASH_SMS_AI_MODEL','KYC_DOCUMENT_AI_MODEL']) {
    assert.equal(api.openAIModel(name), 'gpt-6-luna');
    env.OPENAI_MODEL = 'gpt-6.1-terra';
    assert.equal(api.openAIModel(name), 'gpt-6.1-terra');
    env[name] = 'gpt-6-luna';
    assert.equal(api.openAIModel(name), 'gpt-6-luna');
    delete env.OPENAI_MODEL;
  }
});

test('Responses request uses bearer header, no storage and image content', async () => {
  const { api, requests } = fixture(completion('OK'));
  const result = await api.generateText({ model: 'gpt-6-luna', system: 'Fixture', messages: [{ role: 'user', content: [
    { type: 'text', text: 'Question' }, { type: 'image', image: new Uint8Array([1,2,3]), mimeType: 'image/png' },
  ] }] });
  assert.equal(result.text, 'OK');
  assert.equal(requests[0].url, 'https://api.openai.com/v1/responses');
  assert.equal(requests[0].body.store, false);
  assert.equal(requests[0].body.input[0].content[1].image_url, 'data:image/png;base64,AQID');
  assert.equal(requests[0].headers.Authorization, 'Bearer fixture-only');
});

test('missing key and incomplete responses fail without fabricated answer', async () => {
  const { api, env, requests } = fixture({ status: 'incomplete', output: [] });
  await assert.rejects(api.generateText({model:'gpt-6-luna',prompt:'Fixture'}), /OPENAI_RESPONSE_INCOMPLETE/);
  delete env.OPENAI_API_KEY;
  await assert.rejects(api.generateText({model:'gpt-6-luna',prompt:'Fixture'}), /OPENAI_NOT_CONFIGURED/);
  assert.equal(requests.length, 1);
});

test('NatCash deterministic parsing remains offline; fallback validates JSON', async () => {
  const payload = { amount: 103, currency: 'HTG', senderName: 'Fixture', senderPhone: '40000000', date: '28/06/2026', time: '18:21', referenceCode: 'FIXTURE', balance: 200, transCode: '123456789' };
  const { api, requests } = fixture(completion(JSON.stringify(payload)));
  const parsed = await api.parseNatcashSMS('Vous avez reçu 103 HTG de Fixture 40000000 a 18:21 28/06/2026, contenu: FIXTURE. Votre solde: 200 HTG. TransCode: 123456789. Merci');
  assert.equal(parsed.amount, 103);
  assert.equal(requests.length, 0);
  assert.equal((await api.parseNatcashSMS('Format fixture différent')).transCode, payload.transCode);
  assert.equal(requests[0].body.text.format.type, 'json_object');
});

test('KYC document assistance is disabled by default and never approves', async () => {
  const { api, env, requests } = fixture(completion(JSON.stringify({ risk_level: 'low', observations: [], admin_summary: 'Lisible' })));
  const image = new Blob([new Uint8Array([1,2,3])], {type:'image/png'});
  assert.equal(await api.reviewKycDocuments([image]), null);
  assert.equal(requests.length, 0);
  env.OPENAI_KYC_DOCUMENT_REVIEW_ENABLED = 'true';
  assert.equal((await api.reviewKycDocuments([image])).recommended_status, 'in_review');
  assert.equal(requests.length, 1);
});
