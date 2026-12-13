import { paths } from '../lib/paths.js';
import { readJson, writeJson } from '../lib/store.js';
import { todayIso } from '../lib/stats.js';
import { generateAll } from '../sources/demo.js';

export async function demo(options = {}) {
  const days = Number(options.days ?? 180);
  const seed = Number(options.seed ?? 7);
  const endDate = options.date || todayIso();
  const catalogue = readJson(paths.catalogue);

  const store = generateAll(catalogue, { days, endDate, seed });
  writeJson(paths.observations, store);
  writeJson(paths.dataset, {
    source: 'synthetic',
    seed,
    days,
    endDate,
    generatedAt: new Date().toISOString(),
  });

  console.log(`Generated ${days} days of synthetic history for ${catalogue.length} products, ending ${endDate}.`);
  console.log(`Seed: ${seed}. Wrote data/observations.json.`);
  console.log('');
  console.log('This data is invented. It exists to exercise the scoring engine.');
  console.log('Replace it with real observations before anything is published.');
  return 0;
}
