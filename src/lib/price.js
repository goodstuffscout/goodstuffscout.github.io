/**
 * Price parsing for the free collection path.
 *
 * Amazon renders prices in whatever currency the visitor's session is set to.
 * This machine geolocates to Singapore, so a page that *looks* fine can hand
 * back "S$844.41". Stored as 844.41 that is a 30% error against the real US
 * price, invisible in the output, and it corrupts every median built on top of
 * it. So the rule is strict: a price is only accepted if it is explicitly USD.
 */

const NON_USD = /^(S\$|CDN\$|C\$|A\$|NZ\$|HK\$|MX\$|R\$|£|€|¥|₹|₽|₩|kr|zł)/i;

/**
 * Parse a USD price string into a number.
 *
 * Accepts "$1,299.00" and "US$649.95". Rejects localised currencies, ranges,
 * unit prices, and anything without an explicit dollar sign.
 */
export function parseUsdPrice(text) {
  if (typeof text !== 'string') return null;

  const raw = text.replace(/\s+/g, ' ').trim();
  if (!raw) return null;

  if (NON_USD.test(raw)) return null;
  // "$1,299.00 - $1,499.00", "$13.72 / oz", "$1,299 or more"
  if (/\d\s*[-–—]\s*\$/.test(raw) || /\//.test(raw) || /\bor\b|\bto\b/i.test(raw)) return null;

  const match = raw.match(/^(?:US)?\$\s?(\d{1,3}(?:,\d{3})*|\d+)(?:\.(\d{1,2}))?$/);
  if (!match) return null;

  const value = Number(`${match[1].replace(/,/g, '')}.${match[2] ?? '0'}`);
  if (!Number.isFinite(value) || value <= 0) return null;
  return value;
}

/**
 * Is this price believable next to what we already recorded?
 *
 * The point is to catch a parse failure — a shipping fee, an accessory price,
 * or a currency slip — before it becomes a "deal". A genuine discount of 50%+
 * exists, so this flags rather than blocks; callers decide what to do.
 */
export function plausible(price, recent, { maxJump = 0.6 } = {}) {
  if (!Array.isArray(recent) || recent.length === 0) return { ok: true };
  const last = recent[recent.length - 1].price;
  if (!Number.isFinite(last) || last <= 0) return { ok: true };

  const change = Math.abs(price - last) / last;
  if (change <= maxJump) return { ok: true };

  return {
    ok: false,
    change,
    reason: `${(change * 100).toFixed(0)}% away from the last observation (${last.toFixed(2)})`,
  };
}
