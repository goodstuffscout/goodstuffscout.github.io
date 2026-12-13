import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchProducts, productToDaily } from '../src/sources/keepa.js';
import { mergeObservations } from '../src/sources/manual.js';
import { analyse } from '../src/lib/score.js';
import { todayIso, addDays } from '../src/lib/stats.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'config.json'), 'utf8'));

const OFFSET = 21564000;
const keepaTime = (iso) => Date.parse(`${iso}T00:00:00Z`) / 60000 - OFFSET;

/**
 * The point of this test: a Keepa-shaped response must come out the far end as a
 * scored deal. Every bug in the adapter shows up here as "no deals" — a future
 * date from a bad epoch, a sparse series failing the history gate, or a null
 * offer wiping out the window.
 */
test('a Keepa response becomes a scored deal end to end', async () => {
  const today = todayIso();
  const start = addDays(today, -179);
  const dropDay = addDays(today, -2);

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const asins = (url.searchParams.get('asin') ?? '').split(',').filter(Boolean);

    const products = asins.map((asin) => ({
      asin,
      title: 'Breville Dual Boiler BES920',
      csv: [
        [keepaTime(start), 29999, keepaTime(dropDay), 23999],
        null, null, null, null, null, null, null, null, null, null, null, null,
        null, null, null, null, null,
        // Buy box carries the same prices, which should win.
        [keepaTime(start), 29999, keepaTime(dropDay), 23999],
      ],
    }));

    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(
      JSON.stringify({
        tokensLeft: 59,
        refillIn: 60000,
        refillRate: 1,
        products,
      })
    );
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const { products } = await fetchProducts(['B0DEMOK003'], {
      key: 'test-key',
      baseUrl,
    });

    const daily = productToDaily(products[0], { from: start, to: today });
    assert.equal(daily.length, 180, 'a daily point for every day in the window');
    assert.equal(daily.at(-1).date, today);
    assert.equal(daily.at(-1).price, 239.99);

    const store = mergeObservations({}, daily.map((p) => ({ asin: 'B0DEMOK003', ...p }))).store;

    const result = analyse(
      { asin: 'B0DEMOK003', title: 'Breville Dual Boiler BES920', category: 'espresso', listPrice: 1599 },
      store.B0DEMOK003,
      cfg,
      today
    );

    assert.equal(result.ok, true, `expected a deal, got: ${result.reasons.join('; ')}`);
    assert.equal(result.metrics.current, 239.99);
    assert.ok(result.metrics.median90 > 299, `median90 was ${result.metrics.median90}`);
    assert.ok(result.metrics.discount > 0.19, `discount was ${result.metrics.discount}`);
    assert.ok(result.metrics.rarity > 0.95, `rarity was ${result.metrics.rarity}`);
    assert.ok(result.metrics.score > 50, `score was ${result.metrics.score}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('a flat price is rejected rather than posted as a standing "deal"', async () => {
  const today = todayIso();
  const start = addDays(today, -179);

  const products = [
    {
      asin: 'B0DEMOK003',
      title: 'Breville Dual Boiler BES920',
      csv: [
        [keepaTime(start), 27999],
        null, null, null, null, null, null, null, null, null, null, null, null,
        null, null, null, null, null,
        [keepaTime(start), 27999],
      ],
    },
  ];

  const daily = productToDaily(products[0], { from: start, to: today });
  const store = mergeObservations({}, daily.map((p) => ({ asin: 'B0DEMOK003', ...p }))).store;

  const result = analyse(
    { asin: 'B0DEMOK003', title: 'Breville Dual Boiler BES920', category: 'espresso', listPrice: 1599 },
    store.B0DEMOK003,
    cfg,
    today
  );

  assert.equal(result.ok, false);
  assert.ok(
    result.codes.includes('standing price') || result.codes.includes('small discount'),
    `expected a routine/shallow rejection, got ${JSON.stringify(result.codes)}`
  );
});
