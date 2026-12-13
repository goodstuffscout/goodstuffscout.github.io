import { parseCsv } from '../lib/store.js';
import { normaliseSeries } from '../lib/stats.js';

/** Accepts asin,date,price with either ASIN or asin as the header. */
export function loadPriceCsv(text) {
  const rows = parseCsv(text);
  const points = [];
  const skipped = [];

  for (const [index, row] of rows.entries()) {
    const asin = (row.asin ?? row.ASIN ?? row.Asin ?? '').trim();
    const date = (row.date ?? row.Date ?? '').trim();
    const price = Number(row.price ?? row.Price);

    if (!asin) {
      skipped.push({ line: index + 2, why: 'no asin' });
      continue;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      skipped.push({ line: index + 2, why: `bad date "${date}"` });
      continue;
    }
    if (!Number.isFinite(price) || price <= 0) {
      skipped.push({ line: index + 2, why: `bad price "${row.price}"` });
      continue;
    }
    points.push({ asin, date, price });
  }

  return { points, skipped };
}

export function mergeObservations(store, points) {
  let added = 0;
  for (const { asin, date, price } of points) {
    store[asin] ??= [];
    const existing = store[asin].find((p) => p.date === date);
    if (existing) {
      existing.price = price;
    } else {
      store[asin].push({ date, price });
      added++;
    }
  }
  for (const asin of Object.keys(store)) {
    store[asin] = normaliseSeries(store[asin]);
  }
  return { store, added };
}
