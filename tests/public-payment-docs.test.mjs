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
