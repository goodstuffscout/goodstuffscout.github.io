import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { fetchProducts } from '../src/sources/keepa.js';

const OFFSET = 21564000;
const keepaTime = (iso) => Date.parse(`${iso}T00:00:00Z`) / 60000 - OFFSET;

/** A stand-in for api.keepa.com that records what was asked for. */
async function mockKeepa({ tokensPerMinute = 20 } = {}) {
  const calls = [];
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    calls.push({ path: url.pathname, asins: (url.searchParams.get('asin') ?? '').split(',') });

    const asins = (url.searchParams.get('asin') ?? '').split(',').filter(Boolean);
    const products = asins
      .filter((asin) => asin !== 'B0NOTREAL1')
      .map((asin) => ({
        asin,
        title: `Mock ${asin}`,
        csv: [
          [keepaTime('2026-06-01'), 19999, keepaTime('2026-07-01'), 17999],
          null, null, null, null, null, null, null, null, null, null, null, null,
          null, null, null, null, null,
          [keepaTime('2026-06-01'), 18999],
        ],
      }));

    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(
      JSON.stringify({
        tokensLeft: tokensPerMinute * 60 - asins.length,
        refillIn: 60000,
        refillRate: tokensPerMinute,
        tokensConsumed: asins.length,
        products,
      })
    );
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  return { baseUrl, calls, close: () => new Promise((r) => server.close(r)) };
}

test('fetchProducts batches ASINs and parses the token bucket', async () => {
  const mock = await mockKeepa();
  try {
    const { products, errors, bucket } = await fetchProducts(
      ['B0AAA11111', 'B0BBB22222', 'B0CCC33333'],
      { key: 'test-key', baseUrl: mock.baseUrl, batchSize: 2 }
    );

    assert.equal(products.length, 3);
    assert.equal(errors.length, 0);
    assert.equal(mock.calls.length, 2, 'three ASINs at batch size two is two requests');
    assert.equal(mock.calls[0].asins.length, 2);
    assert.equal(mock.calls[1].asins.length, 1);
    assert.equal(bucket.refillRate, 20);
    assert.ok(bucket.tokensLeft < 1200);
  } finally {
    await mock.close();
  }
});

test('a batch can never exceed the tokens actually available', async () => {
  const mock = await mockKeepa({ tokensPerMinute: 1 });
  try {
    // Bucket capacity on a 1/min plan is 60, so 120 ASINs must be split small.
    const asins = Array.from({ length: 5 }, (_, i) => `B0TEST${String(i).padStart(4, '0')}`);
    await fetchProducts(asins, { key: 'test-key', baseUrl: mock.baseUrl, batchSize: 50 });

    for (const call of mock.calls) {
      assert.ok(call.asins.length <= 60, `sent ${call.asins.length}, bucket holds 60`);
    }
  } finally {
    await mock.close();
  }
});

test('an ASIN Keepa does not return is reported, not silently dropped', async () => {
  const mock = await mockKeepa();
  try {
    const { products, errors } = await fetchProducts(['B0AAA11111', 'B0NOTREAL1'], {
      key: 'test-key',
      baseUrl: mock.baseUrl,
    });

    assert.equal(products.length, 1);
    assert.equal(errors.length, 1);
    assert.equal(errors[0].asins[0], 'B0NOTREAL1');
  } finally {
    await mock.close();
  }
});

test('fetchProducts refuses to run without a key', async () => {
  await assert.rejects(
    () => fetchProducts(['B0AAA11111'], { key: '' }),
    /KEEPA_API_KEY is not set/
  );
});
