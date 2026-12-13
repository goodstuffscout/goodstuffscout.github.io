import { escapeHtml as esc } from './markdown.js';

const NAV = [
  { href: '/', label: 'Today' },
  { href: '/guides/', label: 'Guides' },
  { href: '/how-we-choose/', label: 'How we choose' },
  { href: '/about/', label: 'About' },
];

export function shell({ site, title, description, canonical, body, jsonLd = null, active = '' }) {
  const pageTitle = title ? `${esc(title)} — ${esc(site.name)}` : `${esc(site.name)} — ${esc(site.tagline)}`;

  const nav = NAV.map(
    (item) =>
      `<a href="${item.href}"${active === item.href ? ' aria-current="page"' : ''}>${esc(item.label)}</a>`
  ).join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${pageTitle}</title>
<meta name="description" content="${esc(description)}">
${canonical ? `<link rel="canonical" href="${esc(canonical)}">` : ''}
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title || site.name)}">
<meta property="og:description" content="${esc(description)}">
${canonical ? `<meta property="og:url" content="${esc(canonical)}">` : ''}
<meta property="og:site_name" content="${esc(site.name)}">
<meta name="twitter:card" content="summary">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/styles.css">
<link rel="alternate" type="application/rss+xml" title="${esc(site.name)}" href="/feed.xml">
${jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>` : ''}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="site-head">
  <a class="brand" href="/">${esc(site.name)}</a>
  <nav aria-label="Site">${nav}</nav>
</header>
<main id="main">
${body}
</main>
<footer class="site-foot">
  <p class="disclosure">As an Amazon Associate I earn from qualifying purchases. Prices and availability change; always confirm on Amazon before buying.</p>
  <p><a href="/about/">About</a> · <a href="/how-we-choose/">How we choose</a> · <a href="/disclosure/">Disclosure</a> · <a href="/feed.xml">RSS</a></p>
  <p class="fine">© ${new Date().getFullYear()} ${esc(site.name)}. Product names are trademarks of their owners.</p>
</footer>
</body>
</html>
`;
}

/**
 * An untagged link is an ordinary Amazon link. A link carrying the placeholder
 * tag is worse than untagged: it publishes a fake affiliate identifier and
 * attributes nothing. So the tag is omitted until a real one exists.
 */
function withTag(base, tag) {
  if (!tag || tag === 'REPLACE-ME-20') return base;
  const join = base.includes('?') ? '&' : '?';
  return `${base}${join}tag=${encodeURIComponent(tag)}`;
}

export function productUrl(product, tag) {
  if (product.verified) {
    return withTag(`https://www.amazon.com/dp/${product.asin}`, tag);
  }
  const term = product.title.toLowerCase().startsWith(product.brand.toLowerCase())
    ? product.title
    : `${product.brand} ${product.title}`;
  return withTag(`https://www.amazon.com/s?k=${encodeURIComponent(term)}`, tag);
}

export function productCard(product, tag, { badge = '' } = {}) {
  const verified = product.verified;
  const label = verified ? 'Check price at Amazon' : 'Find it on Amazon';
  const rel = tag && tag !== 'REPLACE-ME-20' ? 'sponsored nofollow noopener' : 'nofollow noopener';
  return `<article class="card">
  ${badge ? `<p class="badge">${esc(badge)}</p>` : ''}
  <p class="kicker">${esc(product.brand)} · ${esc(product.category)}</p>
  <h3>${esc(product.title)}</h3>
  ${product.note ? `<p class="note">${esc(product.note)}</p>` : ''}
  <a class="btn" href="${productUrl(product, tag)}" rel="${rel}" target="_blank">${label}</a>
</article>`;
}

export function productGrid(products, tag) {
  return `<div class="grid">${products.map((p) => productCard(p, tag)).join('\n')}</div>`;
}

export function guideCard(guide) {
  return `<a class="guide-card" href="/guides/${guide.slug}/">
  <p class="kicker">${esc(guide.cluster ?? 'Guide')}</p>
  <h3>${esc(guide.title)}</h3>
  <p class="note">${esc(guide.description)}</p>
</a>`;
}
