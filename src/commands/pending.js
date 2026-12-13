import { paths } from '../lib/paths.js';
import { readJson } from '../lib/store.js';
import { todayIso } from '../lib/stats.js';

/**
 * What still needs a price today.
 *
 * The free collection path is a browser reading Amazon once a day. This prints
 * exactly the URLs still missing, so a run can be resumed after an interruption
 * instead of starting over.
 */
export async function pending(options = {}) {
  const date = options.date || todayIso();
  const catalogue = readJson(paths.catalogue);
  const observations = readJson(paths.observations, {});

  const verified = catalogue.filter((p) => p.verified);
  const missing = verified.filter(
    (p) => !(observations[p.asin] ?? []).some((o) => o.date === date)
  );
  const done = verified.length - missing.length;

  console.log(`\n${date}: ${done}/${verified.length} verified ASINs collected.`);

  if (verified.length === 0) {
    console.log('\nNo verified ASINs yet. Run `node src/cli.js todo` first.\n');
    return 1;
  }

  if (missing.length === 0) {
    console.log('\nAll collected. Run `node src/cli.js run`.\n');
    return 0;
  }

  console.log(`\n${missing.length} to fetch:\n`);
  for (const p of missing) {
    console.log(`${p.asin}  ${p.title}`);
    console.log(`           https://www.amazon.com/dp/${p.asin}`);
  }
  console.log('');
  return 0;
}
