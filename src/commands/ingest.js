import fs from 'node:fs';
import path from 'node:path';
import { paths } from '../lib/paths.js';
import { readJson, writeJson } from '../lib/store.js';
import { loadPriceCsv, mergeObservations } from '../sources/manual.js';
import { plausible } from '../lib/price.js';

export async function ingest(options = {}) {
  const file = options.csv;
  if (!file || file === true) {
    throw new Error(
      'Usage: node src/cli.js ingest --csv prices.csv [--force]\nFormat: asin,date,price\nExample: B0DEMOK001,2026-12-01,648'
    );
  }

  const full = path.resolve(process.cwd(), file);
  if (!fs.existsSync(full)) throw new Error(`no such file: ${full}`);

  const { points, skipped } = loadPriceCsv(fs.readFileSync(full, 'utf8'));
  if (points.length === 0) throw new Error('no usable rows found (need asin,date,price)');

  const store = readJson(paths.observations, {});

  // Synthetic history must never mix with real prices: a fabricated median would
  // sit behind every later comparison and nothing downstream could detect it.
  const dataset = readJson(paths.dataset, { source: 'unknown' });
  if (dataset.source === 'synthetic' && !options['keep-synthetic']) {
    console.log('Replacing synthetic history with observed prices (pass --keep-synthetic to append).\n');
    for (const key of Object.keys(store)) delete store[key];
  }

  // A price is a fact about one product on one day. A wrong one is worse than a
  // missing one, because nothing downstream can tell that it lied.
  const accepted = [];
  const rejected = [];
  for (const point of points) {
    const check = plausible(point.price, store[point.asin] ?? []);
    if (check.ok || options.force) {
      accepted.push(point);
    } else {
      rejected.push({ ...point, reason: check.reason });
    }
  }

  if (accepted.length === 0) {
    console.log(`\nAll ${points.length} row(s) looked wrong. Nothing written.\n`);
    for (const r of rejected.slice(0, 10)) {
      console.log(`  ${r.asin} ${r.date} ${r.price} — ${r.reason}`);
    }
    console.log('\nIf these are real, re-run with --force.\n');
    return 1;
  }

  const { store: merged, added } = mergeObservations(store, accepted);
  writeJson(paths.observations, merged);
  writeJson(paths.dataset, { source: 'observed', updatedAt: new Date().toISOString() });

  const asins = new Set(accepted.map((p) => p.asin));
  console.log(`Read ${points.length} price points for ${new Set(points.map((p) => p.asin)).size} ASINs.`);
  console.log(`Accepted ${accepted.length} across ${asins.size} ASINs; added ${added} new day(s).`);

  if (rejected.length) {
    console.log(`\n! ${rejected.length} row(s) rejected as implausible:`);
    for (const r of rejected.slice(0, 10)) {
      console.log(`  ${r.asin} ${r.date} $${r.price} — ${r.reason}`);
    }
    if (rejected.length > 10) console.log(`  …and ${rejected.length - 10} more`);
    console.log('  A shipping fee, an accessory price, or a misplaced decimal looks exactly like this.');
  }

  if (skipped.length) {
    console.log(`\n${skipped.length} row(s) unreadable:`);
    for (const s of skipped.slice(0, 8)) console.log(`  line ${s.line}: ${s.why}`);
    if (skipped.length > 8) console.log(`  …and ${skipped.length - 8} more`);
  }

  console.log(`\nWrote ${paths.observations}`);
  return 0;
}
