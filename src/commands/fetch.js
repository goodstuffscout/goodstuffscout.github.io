import { paths } from '../lib/paths.js';
import { readJson, writeJson } from '../lib/store.js';
import { todayIso, addDays, windowSeries } from '../lib/stats.js';
import { fetchProducts, productToDaily } from '../sources/keepa.js';
import { mergeObservations } from '../sources/manual.js';

const STOP = new Set([
  'the', 'and', 'with', 'for', 'pro', 'gen', 'inch', 'quart', 'qt', 'ml', 'oz',
]);

function tokensOf(text) {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 3 && !STOP.has(w) && !/^\d+$/.test(w));
}

/**
 * The catalogue title is what we *think* this ASIN is. Keepa returns what it
 * actually is. A mismatch is the cheapest possible guard against sending a
 * reader to the wrong product.
 */
function looksLikeSameProduct(catalogueTitle, brand, keepaTitle) {
  if (!keepaTitle) return false;
  const haystack = keepaTitle.toLowerCase();
  const wanted = tokensOf(`${brand} ${catalogueTitle}`);
  if (!wanted.length) return true;
  return wanted.some((word) => haystack.includes(word));
}

export async function fetch(options = {}) {
  if (!process.env.KEEPA_API_KEY) {
    console.log('\nKEEPA_API_KEY is not set.\n');
    console.log('  1. Subscribe at https://keepa.com/#!api (Pro, EUR 29/mo, is enough:');
    console.log('     it includes 1 token/min = 60-token bucket, and a product costs 1 token).');
    console.log('  2. Copy the key from the API dashboard.');
    console.log('  3. In PowerShell, for this session:');
    console.log('       $env:KEEPA_API_KEY = "your-key-here"');
    console.log('     To persist it:');
    console.log('       setx KEEPA_API_KEY "your-key-here"');
    console.log('  4. Run this command again.\n');
    return 1;
  }

  const catalogue = readJson(paths.catalogue);
  const days = Number(options.days ?? 400);
  const batchSize = Number(options.batch ?? 20);
  const today = options.date || todayIso();
  const from = addDays(today, -(days - 1));

  let targets = catalogue.filter((p) => p.verified);
  if (options.asin && options.asin !== true) {
    const wanted = new Set(String(options.asin).split(',').map((s) => s.trim().toUpperCase()));
    targets = targets.filter((p) => wanted.has(p.asin));
  }

  const placeholders = catalogue.length - catalogue.filter((p) => p.verified).length;

  console.log(`\nKeepa fetch · ${targets.length} verified ASIN(s) · ${from} to ${today}`);
  if (placeholders) {
    console.log(`${placeholders} product(s) skipped: still on placeholder ASINs (run \`todo\`).`);
  }
  if (!targets.length) {
    console.log('\nNothing to fetch. Verify at least one ASIN first.\n');
    return 1;
  }

  const { products, errors, bucket } = await fetchProducts(
    targets.map((p) => p.asin),
    {
      batchSize,
      onBatch: (info) => {
        if (info.waiting) {
          console.log(`  tokens empty (${info.tokensLeft}) — waiting ${Math.round(info.waiting / 1000)}s for the bucket`);
        } else if (info.throttled) {
          console.log(`  rate-limited — waiting ${Math.round(info.throttled / 1000)}s`);
        } else if (info.batch) {
          console.log(`  ${info.batch.length} fetched · ${info.tokensLeft} tokens left · ${info.refillRate}/min`);
        }
      },
    }
  );

  const byAsin = new Map(targets.map((p) => [p.asin, p]));
  const points = [];
  const mismatches = [];
  const empty = [];

  for (const product of products) {
    const entry = byAsin.get(product.asin);
    if (!entry) continue;

    if (!looksLikeSameProduct(entry.title, entry.brand, product.title)) {
      mismatches.push({ asin: product.asin, expected: entry.title, got: product.title ?? '(no title)' });
    }

    const daily = productToDaily(product, { from, to: today });
    if (!daily.length) {
      empty.push({ asin: product.asin, title: entry.title });
      continue;
    }

    for (const point of daily) {
      points.push({ asin: product.asin, date: point.date, price: point.price });
    }
  }

  if (!points.length) {
    console.log('\nNo price history returned. Nothing written.\n');
    if (empty.length) {
      for (const e of empty.slice(0, 10)) console.log(`  no data: ${e.asin}  ${e.title}`);
    }
    if (errors.length) {
      for (const e of errors.slice(0, 10)) console.log(`  error: ${e.asins.join(',')} — ${e.status} ${e.body}`);
    }
    console.log('');
    return 1;
  }

  // Mixing synthetic and observed history would corrupt every median downstream.
  const dataset = readJson(paths.dataset, { source: 'unknown' });
  let store = readJson(paths.observations, {});
  if (dataset.source === 'synthetic' && !options['keep-synthetic']) {
    console.log('\nReplacing synthetic history with observed data (pass --keep-synthetic to append).');
    store = {};
  }

  const { store: merged, added } = mergeObservations(store, points);
  writeJson(paths.observations, merged);
  writeJson(paths.dataset, {
    source: 'observed',
    via: 'keepa',
    fetchedAt: new Date().toISOString(),
    window: { from, to: today },
  });

  const covered = Object.keys(merged).length;
  const deepEnough = Object.values(merged).filter((series) => series.length >= 90).length;

  console.log(`\nWrote ${points.length} daily prices across ${covered} ASIN(s) (${added} new days).`);
  console.log(`  ${deepEnough} ASIN(s) now have the 90 days the scoring gate needs.`);

  if (mismatches.length) {
    console.log(`\n! ${mismatches.length} ASIN(s) returned a title that does not match the catalogue.`);
    console.log('  Check these before trusting their history:');
    for (const m of mismatches.slice(0, 10)) {
      console.log(`  ${m.asin}`);
      console.log(`    catalogue: ${m.expected}`);
      console.log(`    keepa:     ${m.got}`);
    }
  }

  if (empty.length) {
    console.log(`\n${empty.length} ASIN(s) returned no usable price history:`);
    for (const e of empty.slice(0, 10)) console.log(`  ${e.asin}  ${e.title}`);
  }

  if (errors.length) {
    console.log(`\n${errors.length} request error(s):`);
    for (const e of errors.slice(0, 5)) console.log(`  ${e.asins.join(',')} — ${e.status} ${e.body}`);
  }

  if (bucket?.refillRate) {
    console.log(`\nPlan rate: ${bucket.refillRate} token(s)/minute.`);
    const max = bucket.refillRate * 60;
    console.log(`Bucket holds ${max} at once, so keep --batch at or below ${max}.`);
  }

  console.log('\nNext: node src/cli.js run\n');
  return 0;
}
