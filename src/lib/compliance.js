export const DISCLOSURE = 'As an Amazon Associate I earn from qualifying purchases.';

/**
 * Amazon's Operating Agreement allows price display only from the Product
 * Advertising / Creators API (or Amazon's own widgets), with a timestamp and a
 * refresh interval. Until this account clears 10 qualifying sales in a trailing
 * 30 days, there is no compliant API price feed, so anything the pipeline reads
 * from Keepa or a manual CSV is an OBSERVED estimate and must be re-checked
 * before it is published.
 */
export const CLAIM_NOTICE = {
  verified: 'Prices read from the Amazon Creators API at run time.',
  observed:
    'OBSERVED prices only. Re-check every price in SiteStripe immediately before publishing. Do not paste this output to a public channel unchanged.',
};

export const BANNED_PHRASES = [
  'lowest price ever',
  'cheapest ever',
  'best price guaranteed',
  'guaranteed lowest',
  'price error',
  'free',
  '100% off',
  'unbeatable',
  'nobody beats',
];

export function scanCopy(text) {
  const lower = String(text).toLowerCase();
  const hits = [];
  for (const phrase of BANNED_PHRASES) {
    const at = lower.indexOf(phrase);
    if (at !== -1) hits.push({ phrase, index: at });
  }
  return hits;
}

export function buildUrl(asin, tag) {
  if (!tag || tag === 'REPLACE-ME-20') {
    return `https://www.amazon.com/dp/${asin}?tag=REPLACE-ME-20`;
  }
  return `https://www.amazon.com/dp/${asin}?tag=${encodeURIComponent(tag)}`;
}

export function banner(mode) {
  if (mode === 'verified') return null;
  return [
    '> [!WARNING]',
    '> **Unverified price data.** This run used observed prices, not the Amazon',
    '> Creators API. Re-check each price in SiteStripe before posting; Amazon can',
    '> disqualify an account for displaying stale or unofficial price data.',
  ].join('\n');
}
