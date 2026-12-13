import test from 'node:test';
import assert from 'node:assert/strict';
import {
  keepaTimeToIso,
  keepaSeriesToEvents,
  expandDaily,
  combineDaily,
  productToDaily,
} from '../src/sources/keepa.js';

const OFFSET = 21564000;
const keepaTime = (iso) => Date.parse(`${iso}T00:00:00Z`) / 60000 - OFFSET;

test('keepa time 0 is 2011-01-01 (offset applied exactly once)', () => {
  assert.equal(keepaTimeToIso(0), '2011-01-01');
});

test('a known keepa timestamp maps to the right calendar day', () => {
  // 2026-12-13 is 8,388,000 keepa minutes. A double-counted offset lands in 2067.
  assert.equal(keepaTimeToIso(8388000), '2026-12-13');
});

test('keepa series is split into dated events, keeping gaps as null', () => {
  const csv = [keepaTime('2026-06-01'), 19999, keepaTime('2026-07-01'), -1];
  const events = keepaSeriesToEvents(csv);

  assert.equal(events.length, 2);
  assert.deepEqual(events[0], { date: '2026-06-01', price: 199.99 });
  assert.equal(events[1].price, null);
});

test('daily expansion carries a price forward across quiet days', () => {
  const events = [
    { date: '2026-06-01', price: 200 },
    { date: '2026-06-04', price: 180 },
  ];
  const daily = expandDaily(events, { from: '2026-06-01', to: '2026-06-05' });

  assert.deepEqual(daily, [
    { date: '2026-06-01', price: 200 },
    { date: '2026-06-02', price: 200 },
    { date: '2026-06-03', price: 200 },
    { date: '2026-06-04', price: 180 },
    { date: '2026-06-05', price: 180 },
  ]);
});

test('a null event stops the price rather than inventing one', () => {
  const events = [
    { date: '2026-06-01', price: 200 },
    { date: '2026-06-03', price: null },
  ];
  const daily = expandDaily(events, { from: '2026-06-01', to: '2026-06-05' });

  assert.deepEqual(
    daily.map((p) => p.date),
    ['2026-06-01', '2026-06-02']
  );
});

test('a price older than the window is not carried in', () => {
  const daily = expandDaily([{ date: '2025-01-01', price: 200 }], {
    from: '2026-06-01',
    to: '2026-06-03',
    maxCarryDays: 30,
  });
  assert.equal(daily.length, 0);
});

test('buy box is preferred, amazon is the fallback, new is the last resort', () => {
  const merged = combineDaily([
    [{ date: '2026-06-01', price: 180 }],
    [{ date: '2026-06-01', price: 190 }],
    [{ date: '2026-06-02', price: 175 }],
  ]);

  assert.deepEqual(merged, [
    { date: '2026-06-01', price: 180 },
    { date: '2026-06-02', price: 175 },
  ]);
});

test('a realistic product yields a full daily series', () => {
  const product = {
    csv: [
      // Amazon sold it: changes in March, then steady.
      [keepaTime('2026-03-01'), 24999, keepaTime('2026-04-15'), 22999],
      // New-offer series, ignored because buy box exists.
      [keepaTime('2026-03-01'), 25999],
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      // Buy box moved more often.
      [keepaTime('2026-05-01'), 21999, keepaTime('2026-06-01'), -1, keepaTime('2026-06-10'), 20999],
    ],
  };

  const daily = productToDaily(product, { from: '2026-03-01', to: '2026-08-01' });

  assert.ok(daily.length > 100, `expected >100 days, got ${daily.length}`);
  assert.equal(daily[0].date, '2026-03-01');
  assert.equal(daily.at(-1).date, '2026-08-01');
  // 2026-05-01: buy box (219.99) outranks the Amazon price (229.99).
  assert.equal(daily.find((p) => p.date === '2026-05-01').price, 219.99);
  // 2026-06-05: buy box is gone, so the still-purchasable Amazon price fills in.
  assert.equal(daily.find((p) => p.date === '2026-06-05').price, 229.99);
  // 2026-06-10: buy box returns and takes priority again.
  assert.equal(daily.find((p) => p.date === '2026-06-10').price, 209.99);
});

test('a product with no csv yields nothing instead of throwing', () => {
  assert.deepEqual(productToDaily({ csv: null }, { from: '2026-01-01', to: '2026-02-01' }), []);
});
