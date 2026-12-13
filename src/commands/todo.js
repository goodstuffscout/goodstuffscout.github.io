import { paths } from '../lib/paths.js';
import { readJson } from '../lib/store.js';

/**
 * Print every product still carrying a placeholder ASIN, with a ready-made
 * Amazon search URL. Open it, copy the listing URL, paste it into data/urls.txt.
 */
export async function todo() {
  const catalogue = readJson(paths.catalogue);
  const missing = catalogue.filter((p) => !p.verified);

const searchTerm = (p) =>
  p.title.toLowerCase().startsWith(p.brand.toLowerCase()) ? p.title : `${p.brand} ${p.title}`;

  console.log(`\n${missing.length} of ${catalogue.length} products still need a real ASIN.\n`);

  for (const p of missing) {
    const query = encodeURIComponent(searchTerm(p));
    console.log(p.asin.padEnd(14) + p.title);
    console.log(`              https://www.amazon.com/s?k=${query}`);
  }

  if (missing.length === 0) {
    console.log('All ASINs verified. Next: keep collecting daily prices.\n');
    return 0;
  }

  console.log('\nHow to finish');
  console.log('  1. Open each search link, pick the exact product.');
  console.log('  2. Copy the listing URL (it contains /dp/B0XXXXXXXX).');
  console.log('  3. Add a line to data/urls.txt: <catalogue-asin> <url>');
  console.log('  4. Run: node src/cli.js import-urls --file data/urls.txt\n');
  return 0;
}
