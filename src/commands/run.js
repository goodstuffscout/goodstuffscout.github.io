import path from 'node:path';
import { paths } from '../lib/paths.js';
import { readJson, writeText, writeJson } from '../lib/store.js';
import { todayIso } from '../lib/stats.js';
import { analyse, rank } from '../lib/score.js';
import { project, sensitivity } from '../lib/economics.js';
import { renderMarkdown, renderTelegram, buildPushPlan } from '../lib/render.js';
import { usd, usdExact, pct, table } from '../lib/format.js';
import { CLAIM_NOTICE } from '../lib/compliance.js';

export async function run(options = {}) {
  const cfg = readJson(paths.config);
  const catalogue = readJson(paths.catalogue);
  const observations = readJson(paths.observations, {});

  if (Object.keys(observations).length === 0) {
    throw new Error(
      'No price history in data/observations.json. Run `node src/cli.js demo` for synthetic data, or `node src/cli.js ingest --csv prices.csv`.'
    );
  }

  const date = options.date || todayIso();
  const claimMode = options.verified ? 'verified' : 'observed';
  const dataset = readJson(paths.dataset, { source: 'unknown' });
  const synthetic = dataset.source === 'synthetic';
  const maxPosts = Math.min(
    Number(options.top ?? cfg.thresholds.maxPostsPerDay),
    cfg.thresholds.maxPostsPerDay
  );
  const minScore = Number(options['min-score'] ?? 0);

  const results = catalogue.map((product) =>
    analyse(product, observations[product.asin] ?? [], cfg, date)
  );

  const rejected = results.filter((r) => !r.ok);
  const passed = results.filter((r) => r.ok && r.metrics.score >= minScore);
  const deals = rank(passed, maxPosts);
  const econ = deals.length ? project(deals, cfg) : null;

  const markdown = renderMarkdown({ date, cfg, deals, rejected, econ, claimMode, synthetic });
  const telegram = renderTelegram({ date, cfg, deals, claimMode });
  const plan = buildPushPlan({ date, cfg, deals, rejected, claimMode, dataSource: dataset.source });

  const mdFile = path.join(paths.output, `${date}-radar.md`);
  const tgFile = path.join(paths.output, `${date}-telegram.txt`);
  const planFile = path.join(paths.output, `${date}-plan.json`);

  writeText(mdFile, markdown);
  writeText(tgFile, telegram);
  writeJson(planFile, plan);

  console.log(`\nWorth Full Price — ${date}`);
  console.log(
    `${cfg.marketplace} · ${pct(cfg.commissionRate, 1)} kitchen · claim mode: ${claimMode}`
  );
  console.log(`Note: ${CLAIM_NOTICE[claimMode]}\n`);
  if (synthetic) {
    console.log('!! SYNTHETIC DATA — every price below is invented. Do not publish this run.\n');
  }

  if (deals.length === 0) {
    console.log('No deal passed the filters today. That is a legitimate outcome.\n');
  } else {
    const rows = deals.map((d, i) => {
      const m = d.metrics;
      return [
        i + 1,
        m.title.length > 40 ? `${m.title.slice(0, 39)}…` : m.title,
        usd(m.current),
        usd(m.median90),
        pct(m.discount),
        m.lowLabel,
        usdExact(m.commission),
        Math.round(m.score),
      ];
    });
    console.log(table(rows, ['#', 'Product', 'Now', '90d med', 'Off', 'Signal', 'Comm.', 'Score']));
    console.log('');
  }

  const held = passed.length - deals.length;
  console.log(
    `${catalogue.length} products analysed · ${deals.length} posted · ${passed.length} passed · ` +
      `${rejected.length} rejected · ${held} passed but below the cut\n`
  );

  if (econ) {
    console.log('Funnel at current assumptions');
    console.log(
      `  ${econ.assumptions.channelMembers} members · ${pct(econ.assumptions.reachPerPost)} reach · ` +
        `${pct(econ.assumptions.clickRate)} click · ${pct(econ.assumptions.purchaseRate)} buy · ` +
        `${econ.assumptions.postsPerDay} posts/day`
    );
    console.log(`  avg commission ${usdExact(econ.avgCommission)} → ${econ.salesPerMonth.toFixed(1)} sales/mo → ${usd(econ.revenuePerMonth)}/mo`);
    console.log(`  orders needed for ${usd(cfg.targetMonthly)}/mo: ${Math.ceil(econ.ordersNeeded)}\n`);

    const sens = sensitivity(deals, cfg);
    console.log('Sensitivity to channel size');
    console.log(
      table(
        sens.map((s) => [s.members, `${usd(s.revenuePerMonth)}/mo`]),
        ['members', 'revenue']
      )
    );
    console.log('');
  }

  console.log('Written:');
  console.log(`  ${path.relative(process.cwd(), mdFile)}`);
  console.log(`  ${path.relative(process.cwd(), tgFile)}`);
  console.log(`  ${path.relative(process.cwd(), planFile)}`);
  return 0;
}
