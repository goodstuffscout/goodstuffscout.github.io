const DAY_MS = 86400000;

/** Add (or subtract) whole days to an ISO date string. Always works in UTC. */
export function addDays(iso, n) {
  const d = new Date(`${iso}T00:00:00Z`);
  return new Date(d.getTime() + n * DAY_MS).toISOString().slice(0, 10);
}

/** Local calendar date as YYYY-MM-DD. */
export function todayIso(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Whole days from `a` to `b` (b - a). */
export function daysBetween(a, b) {
  return Math.round(
    (new Date(`${b}T00:00:00Z`).getTime() - new Date(`${a}T00:00:00Z`).getTime()) / DAY_MS
  );
}

export function median(values) {
  if (!values || values.length === 0) return NaN;
  const s = [...values].sort((x, y) => x - y);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export function mean(values) {
  if (!values || values.length === 0) return NaN;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export function quantile(values, q) {
  if (!values || values.length === 0) return NaN;
  const s = [...values].sort((x, y) => x - y);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return s[lo];
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
}

/** Observations inside [end - days + 1, end], inclusive. */
export function windowSeries(series, days, endDate) {
  const from = addDays(endDate, -(days - 1));
  return series.filter((p) => p.date >= from && p.date <= endDate);
}

/** Sort ascending and drop duplicate dates, keeping the last value seen. */
export function normaliseSeries(series) {
  const byDate = new Map();
  for (const point of series) byDate.set(point.date, point.price);
  return [...byDate.entries()]
    .map(([date, price]) => ({ date, price }))
    .sort((a, b) => a.date.localeCompare(b.date));
}
