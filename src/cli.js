#!/usr/bin/env node
import { parseArgs } from './lib/args.js';
import { demo } from './commands/demo.js';
import { run } from './commands/run.js';
import { doctor } from './commands/doctor.js';
import { stats } from './commands/stats.js';
import { ingest } from './commands/ingest.js';
import { todo } from './commands/todo.js';
import { importUrls } from './commands/import-urls.js';
import { fetch } from './commands/fetch.js';
import { pending } from './commands/pending.js';

const HELP = `
Worth Full Price — deal scoring for an Amazon US kitchen affiliate channel

  node src/cli.js demo    [--days 180] [--seed 7] [--date YYYY-MM-DD]
      Write synthetic price history so the engine can be tested with no API key.

  node src/cli.js run     [--date YYYY-MM-DD] [--top 5] [--min-score 0] [--verified]
      Score the catalogue against its own history and emit today's shortlist.
      --verified  treat prices as Creators API data (only if they really are).

  node src/cli.js ingest  --csv prices.csv
      Merge observed prices into data/observations.json. Format: asin,date,price

  node src/cli.js fetch   [--days 400] [--batch 20] [--asin B0XXXXXXXX]
      Pull real price history from Keepa for every verified ASIN.
      Needs KEEPA_API_KEY. 1 token per ASIN; Pro's 1 token/min is enough.

  node src/cli.js todo
      List products still on placeholder ASINs, with a search link for each.

  node src/cli.js pending [--date YYYY-MM-DD]
      Verified ASINs that still have no price for the given day.

  node src/cli.js import-urls --file data/urls.txt
      Replace placeholder ASINs with real ones extracted from pasted URLs.

  node src/cli.js doctor
      Validate catalogue, history coverage, threshold feasibility and compliance.

  node src/cli.js stats
      Catalogue economics: medians, how often each item is on sale, commission per sale.

Nothing here displays an authorised Amazon price until the Creators API is enabled.
`;

const commands = { demo, run, doctor, stats, ingest, todo, 'import-urls': importUrls, fetch, pending };

async function main() {
  const [name, ...rest] = process.argv.slice(2);
  const { options } = parseArgs(rest);

  if (!name || name === 'help' || name === '--help' || name === '-h') {
    console.log(HELP);
    return 0;
  }

  const handler = commands[name];
  if (!handler) {
    console.error(`Unknown command: ${name}`);
    console.log(HELP);
    return 1;
  }

  return (await handler(options)) ?? 0;
}

main()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error(`\nError: ${err.message}\n`);
    process.exit(1);
  });
