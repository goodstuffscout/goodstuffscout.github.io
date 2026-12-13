import { paths } from '../lib/paths.js';
import { readJson } from '../lib/store.js';
import { todayIso, median, mean, windowSeries } from '../lib/stats.js';
import { usd, usdExact, pct, table } from '../lib/format.js';

export async function stats() {
  const cfg = readJson(paths.config);
  const catalogue = readJson(paths.catalogue);
  const observations = readJson(paths.observations, {});
  const today = todayIso();
  const rate = cfg.commissionRate;

  const rows = [];
  const commissions = [];

  for (const p of catalogue) {
    const series = observations[p.asin];
    if (!series?.length) continue;
    const w180 = windowSeries(series, 180, today);
    if (!w180.length) continue;

    const prices = w180.map((x) => x.price);
    const med = median(prices);
    const low = Math.min(...prices);
    const promoDays = prices.filter((x) => x <= med * 0.9).length;
    const commission = med * rate;
    commissions.push(commission);

    rows.push([
      p.asin.replace('B0DEMOK', '…'),
      p.title.length > 32 ? `${p.title.slice(0, 31)}…` : p.title,
      usd(med),
      usd(low),
      `${Math.round((promoDays / prices.length) * 100)}%`,
      usdExact(commission),
    ]);
  }

  console.log('\nCatalogue economics — Amazon US kitchen at 4.5%\n');
  console.log(table(rows, ['ASIN', 'Product', 'Median', 'Low', 'Days <10% off', 'Comm. @ median']));
  console.log('');

  if (commissions.length) {
    const avg = mean(commissions);
    const orders = cfg.targetMonthly / avg;
    console.log(`Median commission across the catalogue: ${usdExact(avg)}`);
    console.log(`Orders needed for ${usd(cfg.targetMonthly)}/mo: ${Math.ceil(orders)}`);
    console.log('');
    console.log('The "Days <10% off" column is why this tool exists. A product that sits 20-30% below');
    console.log('median for a fifth of the year is not a deal on the day you post it, and pushing it');
    console.log('trains readers to distrust the channel.');
  }
  console.log('');
  return 0;
}
