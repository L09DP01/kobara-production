import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { requestOpenAIText, selectOpenAIModel, openAIImage, OPENAI_CHAT_URL, OPENAI_DEFAULT_MODEL, OPENAI_COMPLEX_MODEL } from '../src/lib/server/openai-request.ts';

const mockResponse = (text, reason = 'stop') => Response.json({ choices: [{ finish_reason: reason, message: { content: text } }] });

test('uses the direct server API, limits completion cost, disables storage, preserves role and content', async () => {
  const result = await requestOpenAIText({model: OPENAI_COMPLEX_MODEL, system: 'Kobara docs', prompt: 'Ki jan MonCash mache?', maxTokens: 300}, 'test-placeholder-not-real', async (url, init) => {
    assert.equal(url, OPENAI_CHAT_URL);
    assert.equal(init.headers.Authorization, 'Bearer test-placeholder-not-real');
    assert.equal(init.redirect, 'error');
    assert.equal(init.cache, 'no-store');
    const body = JSON.parse(init.body);
    assert.equal(body.store, false);
    assert.equal(body.max_completion_tokens, 300);
    assert.equal(body.reasoning_effort, 'none');
    assert.deepEqual(body.messages, [{ role: 'system', content: 'Kobara docs' }, { role: 'user', content: 'Ki jan MonCash mache?' }]);
    return mockResponse('Repons');
  });
  assert.equal(result.text, 'Repons');
});

test('supports JSON, image data and a low-cost model without a provider-specific URL', async () => {
  const image = openAIImage(new Uint8Array([1, 2, 3]), 'image/png');
  assert.equal(image.image_url.url, 'data:image/png;base64,AQID');
  assert.throws(() => openAIImage(new Uint8Array([1]), 'application/pdf'), /Unsupported image/);
  const result = await requestOpenAIText({model: OPENAI_DEFAULT_MODEL, json: true, messages: [{ role: 'user', content: [{ type: 'text', text: 'JSON' }, image] }]}, 'test-key', async (url, init) => {
    const body = JSON.parse(init.body);
    assert.deepEqual(body.response_format, { type: 'json_object' });
    assert.deepEqual(body.messages[0].content[1], image);
    return mockResponse('{"ok":true}');
  });
  assert.deepEqual(JSON.parse(result.text), { ok: true });
});

test('legacy overrides do not accidentally route back to Gemini; per-feature override wins', () => {
  assert.equal(selectOpenAIModel(['gemini-2.5-flash','gpt-6-luna'], OPENAI_COMPLEX_MODEL), 'gpt-6-luna');
  assert.equal(selectOpenAIModel(['gemini-4-carbon'], OPENAI_COMPLEX_MODEL), OPENAI_COMPLEX_MODEL);
  assert.equal(selectOpenAIModel(['gpt-6.1-terra','gpt-6-luna']), 'gpt-6.1-terra');
});

test('missing key, invalid model, provider failure, refusal and truncated answer do not return hallucinated success', async () => {
  const fail = () => assert.fail('fetch should not be called');
  await assert.rejects(requestOpenAIText({model: OPENAI_DEFAULT_MODEL}, '', fail), /key is not configured/);
  await assert.rejects(requestOpenAIText({model: 'gemini-2.5-flash'}, 'test-key', fail), /Invalid OpenAI model/);
  await assert.rejects(requestOpenAIText({model: OPENAI_DEFAULT_MODEL}, 'test-key', async () => new Response('sensitive-provider-response', {status: 429})), error => error.message === 'OpenAI request failed (HTTP 429)');
  await assert.rejects(requestOpenAIText({model: OPENAI_DEFAULT_MODEL}, 'test-key', async () => mockResponse('{"part":"truncated"}', 'length')), /no complete answer/);
  await assert.rejects(requestOpenAIText({model: OPENAI_DEFAULT_MODEL}, 'test-key', async () => Response.json({choices:[{finish_reason:'stop',message:{refusal:'refused',content:'no'}}]})), /no complete answer/);
});

test('all migrated call sites use the shared provider; identity review is opt-in and advisory', () => {
  const paths = ['src/app/api/docs/ai/chat/route.ts','src/lib/ai/cgu-analyzer.ts','src/lib/server/kyc/ai-compliance-analyst.ts','src/lib/server/kyc/openai-document-review.ts','src/lib/server/log-diagnostic.ts','src/lib/server/log-monitor.ts','src/lib/server/messaging/smart-promotions.ts','src/lib/server/sms/natcash-parser.ts','src/lib/server/whatsapp/assistant.ts'];
  for (const path of paths) {
    const source = readFileSync(new URL('../'+path, import.meta.url), 'utf8');
    assert.match(source,/generateOpenAIText\(/,path);
    assert.doesNotMatch(source, /generativelanguage\.googleapis|@ai-sdk\/google|GEMINI_API_KEY/,path);
  }
  const review = readFileSync(new URL('../src/lib/server/kyc/openai-document-review.ts',import.meta.url),'utf8');
  assert.ok(review.indexOf("OPENAI_KYC_DOCUMENT_REVIEW_ENABLED") < review.indexOf('await loadDocuments()'));
  for (const path of ['src/app/api/kyc/submit/route.ts','src/lib/server/kyc.ts']) {
    const source = readFileSync(new URL('../'+path,import.meta.url),'utf8');
    assert.doesNotMatch(source,/\.download\([^)]*selfie/);
    assert.match(source,/reviewKycDocument/);
  }
});

import { hasVerifiedNatcashFields } from '../src/lib/server/sms/natcash-model-validation.ts';
test('NatCash AI fallback cannot invent payment amount, reference or transaction code', () => {
  const text = 'Vous avez re??u 1,230.50 HTG de EXEMPLE 12345678 à 12:30, contenu: TEST1234. TransCode: 1234567890. Merci';
  const data = { amount: 1230.50, currency: 'HTG', referenceCode: 'TEST1234', transCode: '1234567890' };
  assert.equal(hasVerifiedNatcashFields(text, data), true);
  for (const changes of [{amount: 1230}, {referenceCode:'TEST4321'},{transCode:'1234567891'},{currency:'USD'}]) assert.equal(hasVerifiedNatcashFields(text,{...data,...changes}), false);
  assert.equal(hasVerifiedNatcashFields(text.replace('TransCode:', 'Note:'),data),false);
});
