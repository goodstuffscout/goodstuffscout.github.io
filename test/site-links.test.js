import test from 'node:test';
import assert from 'node:assert/strict';
import { productUrl, productCard } from '../site/lib/layout.js';

const product = {
  asin: 'B0BBYNPV33',
  title: 'Breville Barista Express Impress',
  brand: 'Breville',
  category: 'espresso',
  verified: true,
};

test('a verified product links to its own /dp/ page', () => {
  assert.equal(
    productUrl(product, 'worthfullprice-20'),
    'https://www.amazon.com/dp/B0BBYNPV33?tag=worthfullprice-20'
  );
});

test('an unverified product falls back to a tagged search', () => {
  const url = productUrl({ ...product, verified: false }, 'worthfullprice-20');
  assert.match(url, /^https:\/\/www\.amazon\.com\/s\?k=/);
  assert.match(url, /&tag=worthfullprice-20$/);
});

test('the placeholder tag is dropped rather than published', () => {
  // A link with tag=REPLACE-ME-20 attributes nothing and puts a fake
  // affiliate identifier on the page. Untagged is the honest state.
  const url = productUrl(product, 'REPLACE-ME-20');
  assert.equal(url, 'https://www.amazon.com/dp/B0BBYNPV33');
  assert.doesNotMatch(url, /tag=/);
});

test('a missing tag is treated the same as the placeholder', () => {
  assert.equal(productUrl(product, undefined), 'https://www.amazon.com/dp/B0BBYNPV33');
  assert.equal(productUrl(product, ''), 'https://www.amazon.com/dp/B0BBYNPV33');
});

test('the sponsored attribute only appears when money is actually involved', () => {
  assert.match(productCard(product, 'worthfullprice-20'), /rel="sponsored nofollow noopener"/);
  assert.match(productCard(product, 'REPLACE-ME-20'), /rel="nofollow noopener"/);
  assert.doesNotMatch(productCard(product, 'REPLACE-ME-20'), /sponsored/);
});
