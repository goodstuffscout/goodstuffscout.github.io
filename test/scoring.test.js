import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, median, windowSeries } from '../src/lib/stats.js';
import { analyse, rank } from '../src/lib/score.js';

const CFG = {
  commissionRate: 0.045,
  thresholds: {
    minDiscountVsMedian: 0.08,
    maxDistanceFromLow: 0.15,
    minHistoryDays: 90,
    minPrice: 60,
    minCommission: 8,
    minRarity: 0.55,
    maxStaleDays: 7,
    maxPostsPerDay: 5,
  },
};

const END = '2026-12-13';

function series(days, priceFor) {
  return Array.from({ length: days }, (_, i) => ({
    date: addDays(END, -(days - 1 - i)),
    price: priceFor(i),
  }));
}

const product = { asin: 'B0TEST0001', title: 'Test Product', brand: 'Test', category: 'espresso' };

test('median handles odd and even counts', () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([1, 2, 3, 4]), 2.5);
});

test('windowSeries is inclusive of both ends', () => {
  const s = series(10, () => 1000);
  assert.equal(windowSeries(s, 3, END).length, 3);
  assert.equal(windowSeries(s, 3, END)[2].date, END);
});

test('accepts a genuine, rare drop', () => {
  const s = series(120, (i) => (i === 119 ? 700 : 1000));
  const r = analyse(product, s, CFG, END);
  assert.equal(r.ok, true, r.reasons.join(', '));
  assert.ok(r.metrics.discount > 0.29);
  assert.ok(r.metrics.rarity > 0.98, `rarity was ${r.metrics.rarity}`);
  assert.equal(r.metrics.lowLabel, 'lowest of the last 120 days');
});

test('rejects a price that is routine rather than rare', () => {
  // 60% of the last 120 days at this price: a standing price dressed as a sale.
  const s = series(120, (i) => (i % 5 < 3 ? 800 : 1000));
  const r = analyse(product, s, CFG, END);
  assert.equal(r.ok, false);
  assert.match(r.reasons.join(' '), /standing price/);
});

test('rejects stale observations', () => {
  // Everything shifted back 20 days: the most recent price is three weeks old.
  const s = series(120, () => 1000).map((p) => ({ ...p, date: addDays(p.date, -20) }));
  const r = analyse(product, s, CFG, END);
  assert.equal(r.ok, false);
  assert.match(r.reasons.join(' '), /days old/);
});

test('ignores observations dated after the evaluation day', () => {
  const s = series(120, (i) => (i === 119 ? 700 : 1000));
  const past = addDays(END, -5);
  const r = analyse(product, s, CFG, past);
  // The 700 happened after `past`, so it must not count as the current price.
  assert.equal(r.metrics.current, 1000);
});

test('rejects thin history', () => {
  const s = series(30, (i) => (i === 29 ? 700 : 1000));
  const r = analyse(product, s, CFG, END);
  assert.equal(r.ok, false);
  assert.match(r.reasons.join(' '), /history/);
});

test('rejects a deal whose commission cannot pay for the post', () => {
  const s = series(120, (i) => (i === 119 ? 90 : 110));
  const r = analyse(product, s, CFG, END);
  assert.equal(r.ok, false);
  assert.match(r.reasons.join(' '), /commission/);
});

test('rejects a discount that is far above its historic low', () => {
  // Was 600 once, sits at 1000 all year, drops to 920 today: 8% off, bad value.
  const s = series(120, (i) => (i === 10 ? 600 : i === 119 ? 920 : 1000));
  const r = analyse(product, s, CFG, END);
  assert.equal(r.ok, false);
  assert.match(r.reasons.join(' '), /above its/);
});

test('rank sorts by score and respects the cap', () => {
  const good = analyse(product, series(120, (i) => (i === 119 ? 650 : 1000)), CFG, END);
  const better = analyse(
    { ...product, asin: 'B0TEST0002' },
    series(120, (i) => (i === 119 ? 600 : 1000)),
    CFG,
    END
  );
  assert.equal(good.ok, true);
  assert.equal(better.ok, true);
  const out = rank([good, better], 1);
  assert.equal(out.length, 1);
  assert.equal(out[0].metrics.asin, 'B0TEST0002');
});
