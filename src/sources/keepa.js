/**
 * Keepa adapter.
 *
 * Keepa is useful for history and for finding candidates. It is NOT an
 * authorised source for displaying an Amazon price: the Operating Agreement
 * allows price display only from the Product Advertising / Creators API or
 * Amazon's own widgets. Read Keepa output as `observed` and re-check in
 * SiteStripe before publishing.
 *
 * Set KEEPA_API_KEY to enable fetchCandidateDeals().
 */

const KEEPA_MINUTE_OFFSET = 21564000; // unix minutes at 2011-01-01T00:00:00Z

/**
 * Keepa times are minutes since 2011-01-01 UTC, encoded as unix minutes minus
 * 21,564,000. Add the offset back exactly once — adding it *and* anchoring on
 * the 2011 epoch double-counts it and lands every date ~41 years in the future.
 */
export function keepaTimeToIso(keepaMinutes) {
  const unixMs = (keepaMinutes + KEEPA_MINUTE_OFFSET) * 60000;
  return new Date(unixMs).toISOString().slice(0, 10);
}

/**
 * Convert a Keepa `csv` array (flat [time, price, time, price, ...]) where price
 * is in minor units. -1 means "no data at that moment".
 */
export function fromKeepaCsv(csv, { divisor = 100 } = {}) {
  if (!Array.isArray(csv)) throw new Error('fromKeepaCsv expects Keepa csv array');
  const points = [];
  for (let i = 0; i + 1 < csv.length; i += 2) {
    const time = csv[i];
    const raw = csv[i + 1];
    if (!Number.isFinite(time) || !Number.isFinite(raw) || raw < 0) continue;
    points.push({ date: keepaTimeToIso(time), price: raw / divisor });
  }
  return points;
}

/**
 * Keepa's `csv` is a list of price *changes*, not a daily series. Each series
 * index is a different offer type:
 *   0  AMAZON             1  NEW                18 BUY_BOX_SHIPPING
 * A value of -1 means "no offer at that moment", which must survive parsing so a
 * gap in availability does not get forward-filled as though the price held.
 */
export const CSV = { AMAZON: 0, NEW: 1, BUY_BOX: 18 };

export function keepaSeriesToEvents(series, { divisor = 100 } = {}) {
  const events = [];
  if (!Array.isArray(series)) return events;
  for (let i = 0; i + 1 < series.length; i += 2) {
    const time = series[i];
    const raw = series[i + 1];
    if (!Number.isFinite(time) || !Number.isFinite(raw) || time <= 0) continue;
    events.push({ date: keepaTimeToIso(time), price: raw < 0 ? null : raw / divisor });
  }
  return events.sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Walk a daily grid between `from` and `to` (inclusive), carrying the last known
 * price forward. A null event clears the price, because a gap in availability
 * must not be quoted as though the price held.
 *
 * `maxCarryDays` is deliberately long: a price that has not moved in six months
 * is still the price, and a flat series is exactly what the rarity gate rejects.
 * Truncating it would instead make a stable product look like thin history.
 */
export function expandDaily(events, { from, to, maxCarryDays = 365 }) {
  const out = [];
  let current = null;
  let lastEventDate = null;
  let cursor = 0;

  const start = new Date(`${from}T00:00:00Z`).getTime();
  const end = new Date(`${to}T00:00:00Z`).getTime();

  for (let t = start; t <= end; t += 86400000) {
    const day = new Date(t).toISOString().slice(0, 10);

    while (cursor < events.length && events[cursor].date <= day) {
      current = events[cursor].price;
      lastEventDate = events[cursor].date;
      cursor++;
    }

    if (current == null || lastEventDate == null) continue;

    const age = Math.round((t - new Date(`${lastEventDate}T00:00:00Z`).getTime()) / 86400000);
    if (age > maxCarryDays) continue;

    out.push({ date: day, price: current });
  }

  return out;
}

/** Merge several daily series, preferring the first source that has a price. */
export function combineDaily(sources) {
  const byDate = new Map();
  for (const series of sources) {
    for (const point of series) {
      if (!byDate.has(point.date)) byDate.set(point.date, point.price);
    }
  }
  return [...byDate.entries()]
    .map(([date, price]) => ({ date, price }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Turn one Keepa product object into a daily price series for the US marketplace. */
export function productToDaily(product, { from, to, maxCarryDays = 365 }) {
  if (!product?.csv) return [];
  const parse = (index) => keepaSeriesToEvents(product.csv[index]);
  const order = [CSV.BUY_BOX, CSV.AMAZON, CSV.NEW];

  const daily = order.map((index) =>
    expandDaily(parse(index), { from, to, maxCarryDays })
  );

  // Only prefer a source that actually carries prices in the window.
  return combineDaily(daily.filter((series) => series.length > 0));
}

/** Requires KEEPA_API_KEY. Returns raw deal records for the configured domain. */
export async function fetchCandidateDeals({ domainId = 1, page = 0, key = process.env.KEEPA_API_KEY } = {}) {
  if (!key) {
    throw new Error(
      'KEEPA_API_KEY is not set. Either export a key, or feed observed prices with `node src/cli.js ingest --csv prices.csv`.'
    );
  }
  const url = new URL('https://api.keepa.com/deal');
  url.searchParams.set('key', key);
  url.searchParams.set('domain', String(domainId));
  url.searchParams.set('page', String(page));

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Keepa responded ${res.status}`);
  return res.json();
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Fetch product history for a list of ASINs.
 *
 * Costs 1 token per ASIN. The token bucket is a hard ceiling: on a Keepa Pro
 * plan it holds 60 tokens, so a batch can never exceed what is available right
 * now. This waits for the bucket to refill instead of failing a run at 03:00.
 */
export async function fetchProducts(asins, {
  key = process.env.KEEPA_API_KEY,
  domainId = 1,
  batchSize = 20,
  baseUrl = 'https://api.keepa.com',
  onBatch = () => {},
} = {}) {
  if (!key) {
    throw new Error(
      'KEEPA_API_KEY is not set. Get one from https://keepa.com/#!api, then set it in your shell.'
    );
  }

  const products = [];
  const errors = [];
  let bucket = null;
  let index = 0;

  while (index < asins.length) {
    if (bucket && bucket.tokensLeft < 1) {
      const wait = Math.max(bucket.refillIn ?? 60000, 5000);
      onBatch({ waiting: wait, tokensLeft: bucket.tokensLeft, refillRate: bucket.refillRate });
      await sleep(wait);
    }

    const room = bucket ? Math.max(1, Math.floor(bucket.tokensLeft)) : batchSize;
    const size = Math.min(batchSize, room);
    const batch = asins.slice(index, index + size);

    const url = new URL('/product', baseUrl);
    url.searchParams.set('key', key);
    url.searchParams.set('domain', String(domainId));
    url.searchParams.set('asin', batch.join(','));
    url.searchParams.set('history', '1');

    let res = await fetch(url);

    if (res.status === 429) {
      const retry = Number(res.headers.get('retry-after') ?? 60) * 1000;
      onBatch({ throttled: retry, sent: index });
      await sleep(Math.max(retry, 5000));
      continue;
    }

    if (!res.ok) {
      errors.push({ asins: batch, status: res.status, body: (await res.text()).slice(0, 200) });
      index += batch.length;
      continue;
    }

    const data = await res.json();
    bucket = {
      tokensLeft: data.tokensLeft,
      refillIn: data.refillIn,
      refillRate: data.refillRate,
    };

    const returned = new Map((data.products ?? []).map((p) => [p.asin, p]));
    for (const asin of batch) {
      const product = returned.get(asin);
      if (!product) {
        errors.push({ asins: [asin], status: 'missing', body: 'not returned by Keepa' });
        continue;
      }
      products.push(product);
    }

    onBatch({ batch, tokensLeft: data.tokensLeft, refillRate: data.refillRate });
    index += batch.length;
  }

  return { products, errors, bucket };
}
