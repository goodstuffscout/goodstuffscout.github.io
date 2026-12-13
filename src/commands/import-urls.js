import fs from 'node:fs';
import path from 'node:path';
import { paths } from '../lib/paths.js';
import { readJson, writeJson } from '../lib/store.js';

const ASIN_IN_URL = /\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})/;

/**
 * Turn pasted Amazon product URLs into real catalogue ASINs.
 *
 * Input file, one line per product:
 *   B0DEMOK003 https://www.amazon.com/Some-Product-Name/dp/B0XXXXXXXX
 *
 * Any price history attached to the placeholder ASIN is carried across, so
 * swapping identifiers does not throw away observations.
 */
export async function importUrls(options = {}) {
  const file = options.file;
  if (!file || file === true) {
    throw new Error(
      'Usage: node src/cli.js import-urls --file data/urls.txt\nEach line: <catalogue-asin> <amazon-url>'
    );
  }

  const full = path.resolve(process.cwd(), file);
  if (!fs.existsSync(full)) throw new Error(`no such file: ${full}`);

  const catalogue = readJson(paths.catalogue);
  const observations = readJson(paths.observations, {});
  const byAsin = new Map(catalogue.map((p) => [p.asin, p]));

  const changes = [];
  const problems = [];

  for (const [index, line] of fs.readFileSync(full, 'utf8').split(/\r?\n/).entries()) {
    const text = line.trim();
    if (!text || text.startsWith('#')) continue;

    const parts = text.split(/\s+/);
    if (parts.length !== 2) {
      problems.push(`line ${index + 1}: expected "<catalogue-asin> <url>"`);
      continue;
    }

    const [key, url] = parts;
    const product = byAsin.get(key);
    if (!product) {
      problems.push(`line ${index + 1}: ${key} is not an ASIN in the catalogue`);
      continue;
    }

    const match = url.match(ASIN_IN_URL);
    if (!match) {
      problems.push(`line ${index + 1}: no /dp/ASIN found in ${url}`);
      continue;
    }

    const asin = match[1];
    if (catalogue.some((p) => p.asin === asin && p !== product)) {
      problems.push(`line ${index + 1}: ${asin} is already used by another product`);
      continue;
    }

    if (observations[product.asin]) {
      observations[asin] = observations[product.asin];
      delete observations[product.asin];
    }

    changes.push({ from: product.asin, to: asin, title: product.title });
    product.asin = asin;
    product.verified = true;
    byAsin.set(asin, product);
    byAsin.delete(key);
  }

  writeJson(paths.catalogue, catalogue);
  writeJson(paths.observations, observations);

  console.log(`\nImported ${changes.length} ASINs.`);
  for (const c of changes) console.log(`  ${c.from} -> ${c.to}  ${c.title}`);

  if (problems.length) {
    console.log(`\n${problems.length} line(s) skipped:`);
    for (const p of problems) console.log(`  ${p}`);
  }

  const remaining = catalogue.filter((p) => !p.verified).length;
  console.log(`\n${remaining} product(s) still need a real ASIN. Run \`node src/cli.js todo\` to list them.`);
  return 0;
}
