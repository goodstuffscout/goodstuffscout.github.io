import { paths } from '../lib/paths.js';
import { readJson } from '../lib/store.js';
import { todayIso, median, windowSeries, daysBetween } from '../lib/stats.js';
import { pct, table } from '../lib/format.js';
import { CLAIM_NOTICE } from '../lib/compliance.js';

export async function doctor() {
  const cfg = readJson(paths.config);
  const catalogue = readJson(paths.catalogue);
  const observations = readJson(paths.observations, {});
  const today = todayIso();
  const t = cfg.thresholds;

  const problems = [];
  const warnings = [];
  const seen = new Set();

  for (const p of catalogue) {
    if (!p.asin || !p.title || !p.listPrice) problems.push(`${p.asin ?? '(no asin)'} is missing a required field`);
    if (seen.has(p.asin)) problems.push(`duplicate ASIN ${p.asin}`);
    seen.add(p.asin);
  }

  const unverified = catalogue.filter((p) => p.verified !== true).length;
  if (unverified === catalogue.length) {
    warnings.push('every ASIN in the catalogue is unverified — replace placeholders before linking');
  }

  let covered = 0;
  for (const p of catalogue) {
    const series = observations[p.asin];
    if (!series?.length) {
      warnings.push(`no price history for ${p.asin} (${p.title})`);
      continue;
    }
    covered++;
    const last = series[series.length - 1];
    const gap = daysBetween(last.date, today);
    if (gap > t.maxStaleDays) warnings.push(`${p.asin} last observed ${gap} days ago (max ${t.maxStaleDays})`);
    if (series.length < t.minHistoryDays) {
      warnings.push(`${p.asin} has ${series.length} days of history (need ${t.minHistoryDays})`);
    }
  }

  for (const asin of Object.keys(observations)) {
    if (!seen.has(asin)) warnings.push(`${asin} has price history but is not in the catalogue`);
  }

  // Feasibility: can a price exist that satisfies both the discount floor and
  // the distance-from-low ceiling? If not, the product can never be selected.
  const infeasible = [];
  for (const p of catalogue) {
    const series = observations[p.asin];
    if (!series?.length) continue;
    const w90 = windowSeries(series, 90, today);
    const w180 = windowSeries(series, 180, today);
    if (!w90.length || !w180.length) continue;
    const m90 = median(w90.map((x) => x.price));
    const low = Math.min(...w180.map((x) => x.price));
    const priceCeiling = Math.min(m90 * (1 - t.minDiscountVsMedian), low / (1 - t.maxDistanceFromLow));
    if (priceCeiling < t.minPrice) {
      infeasible.push([p.asin, Math.round(priceCeiling)]);
    }
  }
  for (const [asin, ceiling] of infeasible) {
    warnings.push(`${asin} can never qualify: the only prices that fit both rules are under $${ceiling}, below the $${t.minPrice} floor`);
  }

  if (cfg.commissionRate !== 0.045) {
    warnings.push(`commissionRate is ${pct(cfg.commissionRate, 2)}; Amazon US Kitchen is 4.5%`);
  }
  if (cfg.affiliateTag === 'REPLACE-ME-20') {
    warnings.push('affiliateTag is still the placeholder — links will not attribute');
  }
  if (cfg.marketplace !== 'amazon.com') {
    warnings.push(`marketplace is ${cfg.marketplace}; the 4.5% kitchen rate is the US table`);
  }
  if (t.maxPostsPerDay > 8) warnings.push('more than 8 posts a day is a spam signal, not a strategy');

  console.log('\nWorth Full Price doctor\n');
  console.log(`Catalogue      ${catalogue.length} products, ${unverified} unverified ASINs`);
  console.log(`Price history  ${covered}/${catalogue.length} products covered, ${Object.keys(observations).length} keys`);
  console.log(`Thresholds     ${pct(t.minDiscountVsMedian)} under median, within ${pct(t.maxDistanceFromLow)} of low, min $${t.minPrice}`);
  console.log(`Claim mode     observed — ${CLAIM_NOTICE.observed}`);
  console.log('');

  if (problems.length) {
    console.log('BLOCKING');
    for (const line of problems) console.log(`  x ${line}`);
    console.log('');
  }

  if (warnings.length) {
    console.log('Warnings');
    const rows = warnings.map((w) => ['•', w]);
    console.log(rows.map(([b, w]) => `  ${b} ${w}`).join('\n'));
    console.log('');
  } else {
    console.log('No warnings.\n');
  }

  console.log('Before you publish anything');
  console.log('  1. Three qualifying sales inside 180 days gets the Associates account reviewed at all.');
  console.log('  2. Ten qualifying sales in a trailing 30 days is the Creators API gate.');
  console.log('  3. Until then, price display is not authorised — use SiteStripe and re-check by hand.');
  console.log('  4. Never apply to the programme with a thin or placeholder site: a rejection is not reassessable.');
  console.log('');

  return problems.length ? 1 : 0;
}
