const money = (n, digits) =>
  `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;

export const usd = (n) => money(n, 0);
export const usdExact = (n) => money(n, 2);
export const usdSmart = (n) => (Number.isInteger(Math.round(n * 100) / 100) ? usd(n) : usdExact(n));
export const pct = (n, digits = 0) => `${(n * 100).toFixed(digits)}%`;

export const BAR_FULL = '\u2588';
export const BAR_LIGHT = '\u2591';

export function bar(value, width = 12) {
  const filled = Math.round(Math.max(0, Math.min(1, value)) * width);
  return BAR_FULL.repeat(filled) + BAR_LIGHT.repeat(width - filled);
}

export function table(rows, headers) {
  const widths = headers.map((h, i) =>
    Math.max(String(h).length, ...rows.map((r) => String(r[i] ?? '').length))
  );
  const line = (cells) => cells.map((c, i) => String(c ?? '').padEnd(widths[i])).join('  ');
  const out = [line(headers), widths.map((w) => '-'.repeat(w)).join('  ')];
  for (const r of rows) out.push(line(r));
  return out.join('\n');
}

export function slug(text) {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}
