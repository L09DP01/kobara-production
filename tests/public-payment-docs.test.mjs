import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { getDocContent } from '../src/content/docs/generated.ts';

const root = new URL('../src/content/docs/', import.meta.url);

test('public documentation matches its generated content and omits private implementation details', async () => {
  for (const file of await readdir(root)) {
    if (!file.endsWith('.md')) continue;
    const content = await readFile(new URL(file, root), 'utf8');
    assert.equal(getDocContent(file.slice(0, -3)), content, file);
    assert.doesNotMatch(content, /stripe|PAYPAL_CLIENT_(?:ID|SECRET)|PAYPAL_API_URL|webhook_events|webhook_endpoints|table `payments`/i, file);
  }
});

test('payment reference distinguishes the five public integration paths', () => {
  const docs = getDocContent('payments');
  for (const method of ['moncash', 'natcash', 'paypal', 'kobara']) {
    assert.match(docs, new RegExp('\\| `' + method + '` \\|[^\\n]*', 'i'));
  }
  assert.match(docs, /\| `card` ou `carte` \|[^\n]*modale Kobara[^\n]*SDK/i);
  assert.match(getDocContent('direct-card'), /\/v1\/checkout\/sessions/);
  assert.match(getDocContent('paypal'), /URL officielle d'approbation PayPal/);
  assert.match(getDocContent('hosted-checkout'), /provider: "kobara"/);
  assert.match(getDocContent('quickstart'), /vérifiez la signature du webhook/);
});

test('sidebar has one entry per guide and preserves links to grouped guides', async () => {
  const sidebar = await readFile(new URL('../src/app/docs/docs-client.tsx', import.meta.url), 'utf8');
  const ids = [...sidebar.matchAll(/<NavItem id="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) assert.ok(getDocContent(id), id);
  for (const target of ['direct-card', 'custom-payment-button']) assert.match(getDocContent('payment-sdk'), new RegExp('/docs/' + target));
  assert.match(getDocContent('authentication'), /\/docs\/api-keys/);
  assert.match(getDocContent('payments'), /\/docs\/metadata/);
});

test('JSON examples in public payment and error guides are valid', () => {
  for (const slug of ['payments','payment-sdk','moncash-api','natcash-api','paypal','errors','quickstart']) {
    for (const match of getDocContent(slug).matchAll(/```json\s*\n([\s\S]*?)```/g)) assert.doesNotThrow(() => JSON.parse(match[1]), slug);
  }
});
