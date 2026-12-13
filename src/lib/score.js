import { median, windowSeries, daysBetween, normaliseSeries } from './stats.js';

const clamp01 = (v) => Math.max(0, Math.min(1, v));

/**
 * Weighting rationale:
 *  depth      - the headline reason a reader clicks.
 *  rarity     - protects the channel from promoting discounts that are always on.
 *  commission - ties editorial effort to revenue. This is a business, not a blog.
 *  saving     - absolute dollars off, which is what a reader actually feels.
 *  nearlow    - avoids "10% off, but 30% above its floor" junk.
 *  momentum   - prefers a fresh drop over a long-stale discount.
 */
export const WEIGHTS = {
  depth: 0.3,
  rarity: 0.25,
  commission: 0.18,
  saving: 0.12,
  nearlow: 0.1,
  momentum: 0.05,
};

/**
 * Score one product against its own price history.
 * Returns { ok, product, metrics, reasons, codes }.
 * `reasons` is prose for a human; `codes` is a short tag for a table.
 */
export function analyse(product, rawSeries, cfg, today) {
  const t = cfg.thresholds;
  const rate = product.commissionRate ?? cfg.commissionRate;
  const reasons = [];
  const codes = [];
  const reject = (code, text) => {
    codes.push(code);
    reasons.push(text);
  };

  // Ignore anything dated after the evaluation date: re-scoring a past day must
  // not be contaminated by prices that had not happened yet.
  const series = normaliseSeries(rawSeries ?? []).filter((p) => p.date <= today);
  if (series.length === 0) {
    return { ok: false, product, reasons: [`no price history on or before ${today}`], codes: ['no data'] };
  }

  const last = series[series.length - 1];
  const current = last.price;
  const staleDays = daysBetween(last.date, today);
  const w180 = windowSeries(series, 180, today);
  const w90 = windowSeries(series, 90, today);
  const w7 = windowSeries(series, 7, today);

  if (w180.length < t.minHistoryDays) {
    reject('thin history', `only ${w180.length} days of history (need ${t.minHistoryDays})`);
  }
  if (staleDays > t.maxStaleDays) {
    reject('stale data', `last price is ${staleDays} days old (max ${t.maxStaleDays})`);
  }
  if (current < t.minPrice) {
    reject('price floor', `price ${current} is below the ${t.minPrice} floor - commission not worth a post`);
  }
  if (w180.length === 0 || w90.length === 0) {
    return { ok: false, product, reasons, codes };
  }

  const median90 = median(w90.map((p) => p.price));
  const low180 = Math.min(...w180.map((p) => p.price));
  const median7 = median(w7.map((p) => p.price)) || current;

  const discount = (median90 - current) / median90;
  const saving = median90 - current;
  const commission = current * rate;

  if (commission < t.minCommission) {
    reject('commission floor', `commission ${commission.toFixed(2)} is under the ${t.minCommission} floor - a post would cost more than it earns`);
  }

  // How often this price (or better) has been available. The anti-fake-deal signal.
  const atOrBelow = w180.filter((p) => p.price <= current * 1.01).length;
  const rarity = 1 - atOrBelow / w180.length;
  if (rarity < t.minRarity) {
    reject(
      'standing price',
      `this price or lower was available ${Math.round((1 - rarity) * 100)}% of the last ${w180.length} days - a standing price, not a deal`
    );
  }

  if (discount < t.minDiscountVsMedian) {
    reject('small discount', `${(discount * 100).toFixed(1)}% under median (need ${(t.minDiscountVsMedian * 100).toFixed(0)}%)`);
  }

  const distanceFromLow = (current - low180) / current;
  if (distanceFromLow > t.maxDistanceFromLow) {
    reject('above low', `${Math.round(distanceFromLow * 100)}% above its ${w180.length}-day low (max ${(t.maxDistanceFromLow * 100).toFixed(0)}%)`);
  }

  const lowLabel =
    current <= low180 * 1.005
      ? `lowest of the last ${w180.length} days`
      : `${Math.round(distanceFromLow * 100)}% above its ${w180.length}-day low`;

  const components = {
    depth: clamp01(discount / 0.45),
    rarity: clamp01(rarity),
    commission: clamp01(commission / 40),
    saving: clamp01(saving / 400),
    nearlow: 1 - clamp01((current - low180) / (0.25 * median90)),
    momentum: clamp01((median7 - current) / (0.3 * median90)),
  };

  const score = 100 * Object.entries(WEIGHTS).reduce((sum, [k, w]) => sum + components[k] * w, 0);

  return {
    ok: reasons.length === 0,
    product,
    reasons,
    codes,
    metrics: {
      asin: product.asin,
      title: product.title,
      brand: product.brand,
      category: product.category,
      current,
      lastSeen: last.date,
      staleDays,
      median90,
      median7,
      low180,
      discount,
      saving,
      commission,
      commissionRate: rate,
      atOrBelow,
      historyDays: w180.length,
      rarity,
      distanceFromLow,
      lowLabel,
      score,
      components,
    },
  };
}

/** Sort by score, keep only passing deals, cap the list. */
export function rank(deals, max = 5) {
  return deals
    .filter((d) => d.ok)
    .sort((a, b) => b.metrics.score - a.metrics.score)
    .slice(0, max);
}
