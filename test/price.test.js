import test from 'node:test';
import assert from 'node:assert/strict';
import { parseUsdPrice, plausible } from '../src/lib/price.js';

test('parses plain and comma-grouped USD prices', () => {
  assert.equal(parseUsdPrice('$649.95'), 649.95);
  assert.equal(parseUsdPrice('$1,299.00'), 1299);
  assert.equal(parseUsdPrice('US$79.99'), 79.99);
  assert.equal(parseUsdPrice('  $199 '), 199);
  assert.equal(parseUsdPrice('$1,033.5'), 1033.5);
});

test('refuses a localised currency instead of storing a wrong number', () => {
  // The exact string this machine returns when the currency preference slips.
  assert.equal(parseUsdPrice('S$844.41'), null);
  assert.equal(parseUsdPrice('£599.00'), null);
  assert.equal(parseUsdPrice('€649,95'), null);
  assert.equal(parseUsdPrice('CDN$899.99'), null);
});

test('refuses ambiguous formats', () => {
  assert.equal(parseUsdPrice('$1,299.00 - $1,499.00'), null);
  assert.equal(parseUsdPrice('$13.72 / oz'), null);
  assert.equal(parseUsdPrice('649.95'), null, 'no dollar sign is not proof of USD');
  assert.equal(parseUsdPrice(''), null);
  assert.equal(parseUsdPrice(null), null);
  assert.equal(parseUsdPrice('$0.00'), null);
});

test('a normal day-to-day move is plausible', () => {
  assert.deepEqual(plausible(640, [{ date: '2026-12-12', price: 650 }]), { ok: true });
});

test('a currency slip is caught at parse time, not by magnitude', () => {
  // S$844.41 is only ~30% from the real $649.95, so a magnitude guard would
  // wave it through. This is why parseUsdPrice refuses it outright.
  assert.equal(parseUsdPrice('S$844.41'), null);
});

test('a gross parse error is caught before it is scored as a deal', () => {
  // Cents not divided: $649.95 recorded as 64995.
  const cents = plausible(64995, [{ date: '2026-12-12', price: 649.95 }]);
  assert.equal(cents.ok, false);

  // An accessory price picked up instead of the machine.
  const accessory = plausible(9.99, [{ date: '2026-12-12', price: 649.95 }]);
  assert.equal(accessory.ok, false);
});

test('no history means nothing to compare, so it passes', () => {
  assert.deepEqual(plausible(500, []), { ok: true });
});
