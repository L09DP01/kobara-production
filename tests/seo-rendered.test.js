import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';

const port = Number(process.env.SEO_TEST_PORT || 4317);
const main = 'https://kobara.app';
const docs = 'https://docs.kobara.app';
const help = 'https://help.kobara.app';

function get(url) {
  const target = new URL(url);
  return new Promise((resolve, reject) => {
    const req = http.get({
      hostname: '127.0.0.1', port, path: target.pathname + target.search,
      headers: { Host: target.host, 'User-Agent': 'Googlebot' },
    }, res => {
      res.setEncoding('utf8');
      let body = '';
      res.on('data', chunk => { body += chunk; });
      res.on('error', reject);
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.setTimeout(20000, () => req.destroy(new Error(`Timeout: ${url}`)));
    req.on('error', reject);
  });
}

function attribute(tag, name) {
  return tag.match(new RegExp(`\\b${name}="([^"]*)"`, 'i'))?.[1];
}

function assertCanonical(page, url, canonical = url) {
  assert.equal(page.status, 200, url);
  const tags = page.body.match(/<link\b[^>]*>/gi) || [];
  const canonicals = tags.filter(tag => attribute(tag, 'rel') === 'canonical');
  assert.equal(canonicals.length, 1, url);
  assert.equal(new URL(attribute(canonicals[0], 'href')).href, new URL(canonical).href, url);
  assert.doesNotMatch(String(page.headers['x-robots-tag'] || ''), /noindex/i, url);
  for (const tag of page.body.match(/<meta\b[^>]*>/gi) || []) {
    if (/^(robots|googlebot)$/i.test(attribute(tag, 'name') || '')) {
      assert.doesNotMatch(attribute(tag, 'content') || '', /noindex/i, url);
    }
  }
}

const guides = ['moncash', 'natcash'].map(wallet => `${docs}/docs/${wallet}-api`);
const articles = ['moncash', 'natcash'].map(wallet => `${help}/${wallet}/accept-payments`);

test('each host exposes only direct, indexable and self-canonical sitemap URLs', async t => {
  for (const origin of [main, docs, help]) {
    const sitemap = await get(origin + '/sitemap.xml');
    assert.equal(sitemap.status, 200);
    const robots = await get(origin + '/robots.txt');
    assert.equal(robots.status, 200);
    assert.ok(robots.body.includes(`Sitemap: ${origin}/sitemap.xml`));
    const urls = [...sitemap.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
    assert.ok(urls.length > 0);
    assert.equal(new Set(urls).size, urls.length);
    const required = origin === docs ? [...guides, ...['quickstart', 'payments', 'webhooks'].map(slug => `${docs}/docs/${slug}`)] : origin === help ? [help + '/', ...articles] : [main + '/', main + '/pricing'];
    for (const url of required) assert.ok(urls.includes(url), url);
    for (let i = 0; i < urls.length; i += 5) {
      await Promise.all(urls.slice(i, i + 5).map(async url => {
        assert.equal(new URL(url).origin, origin);
        assertCanonical(await get(url), url);
      }));
    }
    t.diagnostic(`${origin}: ${urls.length} URLs checked`);
  }
});

test('guide links are present and resolve; aliases preserve the corresponding page', async () => {
  const home = await get(main + '/');
  const quickstart = await get(docs + '/docs/quickstart');
  for (const [index, guide] of guides.entries()) {
    const article = articles[index];
    const html = (await get(guide)).body;
    for (const [page, target, base] of [[home, guide, main], [quickstart, guide, docs], [await get(article), guide, help], [{ body: html }, article, docs]]) {
      const links = [...page.body.matchAll(/<a\b[^>]*href="([^"]+)"/gi)].map(match => match[1]);
      assert.ok(links.some(href => new URL(href, base).href === target), target);
    }
    assert.equal((html.match(/<h1\b/gi) || []).length, 1, guide);
    assert.match(html, /API (MonCash|NatCash) en Haïti/);
    const alias = main + new URL(guide).pathname;
    const response = await get(alias);
    assert.equal(response.status, 308, alias);
    assert.equal(response.headers.location, guide);
    const helpAlias = main + '/help' + new URL(article).pathname;
    assertCanonical(await get(helpAlias), helpAlias, article);
  }
  assert.notEqual(attribute((await get(guides[0])).body.match(/<meta name="description"[^>]*>/i)[0], 'content'),
    attribute((await get(guides[1])).body.match(/<meta name="description"[^>]*>/i)[0], 'content'));
});
