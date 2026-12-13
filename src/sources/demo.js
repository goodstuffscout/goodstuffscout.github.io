import { addDays } from '../lib/stats.js';

function hashSeed(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const roundPrice = (value) => Math.max(1, Math.round(value));

/**
 * Synthetic but structurally realistic price history, so the scoring engine can
 * be exercised and tested before a single API key exists.
 *
 * It deliberately includes the three traps a real deal feed must survive:
 *   - routine, frequent promotions (look like deals, are not)
 *   - an old historic floor that today's price should not be compared against
 *   - "always on sale" catalogue items that never deserve a post
 */
export function generateHistory(product, { days = 180, endDate, seed = 1 } = {}) {
  const rnd = mulberry32((hashSeed(product.asin) ^ seed) >>> 0);
  const base = product.listPrice * (0.86 + rnd() * 0.1);
  const factor = new Array(days).fill(1);

  const addPromo = (start, len, mult) => {
    for (let i = Math.max(0, start); i < Math.min(start + len, days); i++) factor[i] *= mult;
  };

  if (product.demoAlwaysOnSale) {
    // Roughly one week in three at a modest discount, all year. Never a deal.
    for (let start = 5; start < days; start += 21) {
      addPromo(start, 8, 0.9 + rnd() * 0.04);
    }
  } else {
    const routine = 2 + Math.floor(rnd() * 3);
    for (let i = 0; i < routine; i++) {
      addPromo(10 + Math.floor(rnd() * (days - 40)), 3 + Math.floor(rnd() * 5), 0.84 + rnd() * 0.08);
    }

    // A genuine historic floor, placed early: real, but not relevant to today.
    if (rnd() < 0.85) {
      addPromo(20 + Math.floor(rnd() * Math.max(10, days - 80)), 2 + Math.floor(rnd() * 3), 0.72 + rnd() * 0.06);
    }
  }

  if (product.demoHero) {
    const len = 2 + Math.floor(rnd() * 3);
    // Clear the preceding month so the drop is genuinely rare, not routine.
    for (let i = Math.max(0, days - len - 30); i < days; i++) factor[i] = 1;
    addPromo(days - len, len, 0.7 + rnd() * 0.08);
  }

  const series = [];
  for (let i = 0; i < days; i++) {
    const noise = 0.995 + rnd() * 0.01;
    const price = Math.max(product.listPrice * 0.4, base * factor[i] * noise);
    series.push({ date: addDays(endDate, -(days - 1 - i)), price: roundPrice(price) });
  }
  return series;
}

export function generateAll(catalogue, { days = 180, endDate, seed = 1 } = {}) {
  const store = {};
  for (const product of catalogue) {
    store[product.asin] = generateHistory(product, { days, endDate, seed });
  }
  return store;
}
