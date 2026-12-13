import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderMarkdown, parseFrontmatter, escapeHtml as esc } from './lib/markdown.js';
import { shell, productCard, productGrid, guideCard } from './lib/layout.js';
import { slug } from '../src/lib/format.js';

const SITE_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SITE_DIR, '..');
const DIST = path.join(ROOT, 'dist');
const DATA = path.join(ROOT, 'data');

const loadJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const write = (rel, contents) => {
  const file = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, contents, 'utf8');
};

const site = loadJson(path.join(SITE_DIR, 'config.json'));
const cfg = loadJson(path.join(DATA, 'config.json'));
const catalogue = loadJson(path.join(DATA, 'catalogue.json'));
const tag = cfg.affiliateTag;

const keyOf = (p) => p.key ?? slug(p.title.replace(/['\u2019]/g, ''));
const byKey = new Map(catalogue.map((p) => [keyOf(p), p]));

const url = (p) => `${site.domain.replace(/\/$/, '')}${p}`;

// Every internal link is root-relative ("/guides/"), which only resolves on a
// site served from a domain root. A GitHub project page (user.github.io/repo)
// would break every navigation, so fail loudly instead of shipping a broken site.
{
  let pathname;
  try {
    pathname = new URL(site.domain).pathname;
  } catch {
    throw new Error(`site/config.json "domain" is not a valid URL: ${site.domain}`);
  }
  if (pathname !== '/' && pathname !== '') {
    throw new Error(
      `site/config.json "domain" must be a root domain, not a subpath: ${site.domain}\n` +
        'Internal links are root-relative, so host this at a domain root ' +
        '(for GitHub Pages use a <username>.github.io repository, or a Netlify/Cloudflare subdomain).'
    );
  }
}

function readDir(dir, ext = '.md') {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(ext))
    .map((file) => {
      const raw = fs.readFileSync(path.join(dir, file), 'utf8');
      const { data, body } = parseFrontmatter(raw);
      return { ...data, slug: data.slug ?? path.basename(file, ext), body };
    });
}

const guides = readDir(path.join(SITE_DIR, 'content', 'guides')).sort((a, b) =>
  String(b.updated ?? '').localeCompare(String(a.updated ?? ''))
);
const pages = readDir(path.join(SITE_DIR, 'content', 'pages'));

const shortcodes = (where) => ({
  product: (key) => {
    const product = byKey.get(key);
    if (!product) throw new Error(`${where}: no product with key "${key}"`);
    return productCard(product, tag);
  },
  products: (category) => {
    const list = catalogue.filter((p) => p.category === category);
    if (!list.length) throw new Error(`${where}: no products in category "${category}"`);
    return productGrid(list, tag);
  },
});

function latestPlan() {
  const out = path.join(ROOT, 'output');
  if (!fs.existsSync(out)) return null;
  const files = fs
    .readdirSync(out)
    .filter((f) => f.endsWith('-plan.json'))
    .sort()
    .reverse();
  return files.length ? JSON.parse(fs.readFileSync(path.join(out, files[0]), 'utf8')) : null;
}

function renderGuide(guide) {
  const article = renderMarkdown(guide.body, shortcodes(guide.slug));
  const body = `<article class="prose">
  <p class="kicker">${esc(guide.cluster ?? 'Guide')}</p>
  <h1>${esc(guide.title)}</h1>
  <p class="meta">Updated ${esc(guide.updated ?? '')} · ${esc(site.name)}</p>
  ${article}
  <p class="back"><a href="/guides/">All guides</a></p>
</article>`;

  return shell({
    site,
    title: guide.title,
    description: guide.description,
    canonical: url(`/guides/${guide.slug}/`),
    body,
    active: '/guides/',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: guide.title,
      description: guide.description,
      dateModified: guide.updated,
      author: { '@type': 'Organization', name: site.name },
      publisher: { '@type': 'Organization', name: site.name },
      mainEntityOfPage: url(`/guides/${guide.slug}/`),
    },
  });
}

const datasetFile = path.join(DATA, 'dataset.json');
const dataset = fs.existsSync(datasetFile) ? loadJson(datasetFile) : { source: 'unknown' };
const preview = process.argv.includes('--preview-data');
const radarAllowed = dataset.source === 'observed' || (preview && dataset.source === 'synthetic');

function renderIndex() {
  const plan = radarAllowed ? latestPlan() : null;

  // The plan carries the source its prices came from. A synthetic plan left over
  // from a demo must never render on a build that has since ingested real prices,
  // so the plan's own label is what decides, not the dataset's.
  const usable =
    plan &&
    (plan.dataSource === 'observed' || (preview && plan.dataSource === 'synthetic'));
  const deals = usable ? plan.deals ?? [] : [];
  const radar = deals
    .map((deal) => {
      const product = catalogue.find((p) => p.asin === deal.asin);
      if (!product) return '';
      return productCard(product, tag, {
        badge: `${Math.round(deal.discount * 100)}% under its 90-day median`,
      });
    })
    .filter(Boolean)
    .join('\n');

  // A section that says "nothing here yet" above the fold is worse than no
  // section. The radar appears when it has something measured to say, and the
  // hero already explains the premise until then.
  const radarSection = radar
    ? `<section>
  <h2>Today's radar</h2>
  ${
    dataset.source === 'synthetic'
      ? '<p class="preview-flag">Preview build — these deals are synthetic test data, not live prices.</p>'
      : ''
  }
  <p class="note">Ranked by discount against each product's own 90-day median, how rarely that price appears, and what it pays. Updated ${esc(plan.date)}.</p>
  <div class="grid">${radar}</div>
</section>`
    : '';

  const body = `<section class="hero">
  <p class="kicker">Kitchen · Amazon US</p>
  <h1>Kitchen gear worth buying — and when</h1>
  <p class="lede">We track what kitchen equipment actually costs over time, so a discount has to earn its place. No list prices presented as savings, no "deals" that are on sale all year.</p>
</section>

${radarSection}

<section>
  <h2>Buying guides</h2>
  <div class="grid">${guides.map(guideCard).join('\n')}</div>
</section>`;

  return shell({
    site,
    title: '',
    description: site.description,
    canonical: url('/'),
    body,
    active: '/',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: site.name,
      url: url('/'),
    },
  });
}

function renderGuidesIndex() {
  const body = `<section class="hero">
  <p class="kicker">Guides</p>
  <h1>What to buy, and what to skip</h1>
  <p class="lede">Every guide is built from documented specifications and tracked prices, not from press samples.</p>
</section>
<div class="grid">${guides.map(guideCard).join('\n')}</div>`;
  return shell({
    site,
    title: 'Guides',
    description: 'Buying guides for espresso machines, grinders, cookware and kitchen appliances.',
    canonical: url('/guides/'),
    body,
    active: '/guides/',
  });
}

function renderPage(page) {
  const article = renderMarkdown(page.body, shortcodes(page.slug));
  const body = `<article class="prose">
  <h1>${esc(page.title)}</h1>
  ${article}
</article>`;
  return shell({
    site,
    title: page.title,
    description: page.description,
    canonical: url(`/${page.slug}/`),
    body,
  });
}

// ---- build ----------------------------------------------------------------

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

const written = [];

write('index.html', renderIndex());
write('guides/index.html', renderGuidesIndex());
for (const guide of guides) {
  write(`guides/${guide.slug}/index.html`, renderGuide(guide));
}
for (const page of pages) {
  write(`${page.slug}/index.html`, renderPage(page));
}

const publicDir = path.join(SITE_DIR, 'public');
for (const file of fs.readdirSync(publicDir)) {
  fs.copyFileSync(path.join(publicDir, file), path.join(DIST, file));
}

const urls = ['/', '/guides/', ...guides.map((g) => `/guides/${g.slug}/`), ...pages.map((p) => `/${p.slug}/`)];
write(
  'sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${url(u)}</loc></url>`).join('\n')}
</urlset>
`
);

write(
  'feed.xml',
  `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
<title>${esc(site.name)}</title>
<link>${url('/')}</link>
<description>${esc(site.description)}</description>
${guides
  .map(
    (g) => `<item><title>${esc(g.title)}</title><link>${url(`/guides/${g.slug}/`)}</link><description>${esc(
      g.description
    )}</description></item>`
  )
  .join('\n')}
</channel></rss>
`
);

write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${url('/sitemap.xml')}\n`);

console.log(`\nBuilt ${guides.length} guides and ${pages.length} pages into dist/`);
console.log(`  index.html, guides/, ${pages.map((p) => `${p.slug}/`).join(', ')}`);
if (tag === 'REPLACE-ME-20') {
  console.log('\n! affiliateTag is still the placeholder — every outbound link is unattributed.');
}
if (!radarAllowed && dataset.source === 'synthetic') {
  console.log('\n! Radar hidden: the price history is synthetic. Rebuild with --preview-data to see it locally.');
}
if (/\.example(?:\/|$)|example\.(?:com|org|net)/.test(site.domain)) {
  console.log('\n! Canonical URLs still point at a placeholder domain. Set site/config.json "domain" before deploying.');
} else {
  console.log(`  domain: ${site.domain}`);
}
console.log('');
