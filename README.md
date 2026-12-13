# Good Stuff Scout

A deal-scoring pipeline for an Amazon US **kitchen** affiliate channel, published
under a brand that is deliberately not kitchen-only: the catalogue starts in the
kitchen, and the same pipeline takes bakeware, storage, tools and other home goods.

It answers one question every morning: *of everything in the catalogue, which few
deals are genuinely worth a post today — and what is each one worth in commission?*

It is not a scraper. It is the engine that decides what the site and the channel
get told — plus a static site that renders those decisions.

---

## Why kitchen, and why this shape

- **4.5% is the best usable rate on the US table.** Kitchen sits alongside books
  and automotive at 4.5%, above home/tools at 3% and PCs at 2.5%.
- **Average order value is $300–$1,500.** At ~$450 a sale, $1,000/month is about
  50 orders. A general deals site at $55 a sale needs 725.
- **Deal content is perishable.** A "today's deals" page cannot rank, because the
  deal is gone by the time it ranks. So the radar exists to feed a push channel
  (Telegram, newsletter, Pinterest), while evergreen buyer's guides carry the
  search traffic. This tool builds the radar half.
- **Fake discounts are how deal channels die.** Amazon list prices are routinely
  inflated, so the engine ignores them entirely and compares today's price only
  against the product's own observed history.

---

## Quick start

```bash
npm test                     # 37 tests: scoring, price parsing, Keepa, site links
node src/cli.js demo         # synthetic 180-day history for the whole catalogue
node src/cli.js run          # score, rank, emit today's shortlist
node src/cli.js doctor       # validate data, thresholds, compliance
node src/cli.js stats        # catalogue economics
node src/cli.js pending      # verified ASINs still missing today's price
node src/cli.js ingest --csv data/prices-YYYY-MM-DD.csv
```

Real prices, once you have them:

```bash
node src/cli.js ingest --csv prices.csv    # asin,date,price
```

A run writes three files to `output/`:

| File | Purpose |
|---|---|
| `YYYY-MM-DD-radar.md` | the editorial brief: ranked deals, evidence, rejections, economics |
| `YYYY-MM-DD-telegram.txt` | posting-ready copy, one block per deal |
| `YYYY-MM-DD-plan.json` | machine-readable, for a publisher or scheduler |

---

## The site

`site/` is a zero-dependency static generator. Content is Markdown; product
cards, links and category grids are injected from the catalogue.

```bash
node site/build.js                # -> dist/
node site/build.js --preview-data # include synthetic radar locally, never deploy
node site/serve.js                # http://localhost:8080
```

What it emits: home page, guide index, one page per guide, `about`,
`how-we-choose`, `disclosure`, `sitemap.xml`, `feed.xml`, `robots.txt`, and
JSON-LD on every page.

**No price is ever printed on the site.** Cards link out with "Check price",
which is both accurate and the only wording the Operating Agreement allows
without API-sourced data.

Three safety rules are enforced by the build:

- The radar section is omitted unless the *plan file itself* says its prices were
  observed. Checking `dataset.json` was not enough: a synthetic plan left over
  from a demo would still render after real prices were ingested. The plan now
  carries `dataSource`, and the site believes the plan, not the run order.
- A `domain` with a path component is a hard error. Every internal link is
  root-relative, so `user.github.io/repo` would ship a site where nothing
  navigates. Root domains only; see `DEPLOY.md`.
- Unverified ASINs fall back to a search URL instead of a broken `/dp/` link, and
  the placeholder affiliate tag is dropped entirely rather than published as a
  fake identifier. Untagged links are ordinary Amazon links; `rel="sponsored"` is
  only emitted when a real tag exists.

Guides reference products by an explicit `key` in the catalogue
(`{{product:vitamix-5200-blender}}`) or by category (`{{products:grinder}}`), so
replacing an ASIN never breaks a page.

Publishing is free and documented in `DEPLOY.md`; `.github/workflows/pages.yml`
runs the tests, builds, and deploys to GitHub Pages on every push to `main`.

---

## The scoring model

Six components, weighted, each normalised to 0–1:

| Component | Weight | What it measures |
|---|---|---|
| `depth` | 0.30 | discount against the 90-day median (full marks at 45% off) |
| `rarity` | 0.25 | how few of the last 180 days were at or below today's price |
| `commission` | 0.18 | dollars earned per sale (full marks at $40) |
| `saving` | 0.12 | absolute dollars off |
| `nearlow` | 0.10 | distance above the 180-day low |
| `momentum` | 0.05 | whether the drop is fresh |

`rarity` is the component that matters most and is the one most deal sites lack.
A "40% off" badge on something that has been 40% off for a third of the year is
not a deal, and readers learn to ignore it.

### Hard gates

A product is rejected unless *all* of these hold:

- at least 90 days of history
- last observation within 7 days
- price at or above $60
- commission at or above $8
- rarity at or above 0.55
- at least 8% below the 90-day median
- no more than 15% above the 180-day low

All threshold values live in `data/config.json`. `doctor` checks that they are
mutually feasible — if the discount floor and the distance-from-low ceiling
cannot both be satisfied at a price above the commission floor, it says so.

---

## Data path to production

**Stage 0 — demo.** `node src/cli.js demo`. Synthetic. Exercises the engine with
no keys and no accounts. Never publish it.

**Stage 1 — observed.** Real prices, no subscription. Prices are *observed*, not
authorised for display, and every output is stamped accordingly.

There is no free price-*history* API. Amazon blocks scripted requests after
roughly four page loads; CamelCamelCamel and Slickdeals are behind Cloudflare;
Keepa's only unauthenticated output is a chart image. So history is
**accumulated**, one day at a time, from a real browser session:

```bash
node src/cli.js pending        # which verified ASINs still need today's price
#   ... read each price in a browser, write data/prices-YYYY-MM-DD.csv ...
node src/cli.js ingest --csv data/prices-YYYY-MM-DD.csv
node src/cli.js run
```

Capture rules, both enforced in code:

- **The price must be unambiguously USD.** This machine geolocates to Singapore,
  so Amazon happily renders `S$844.41`. `parseUsdPrice` (`src/lib/price.js`)
  refuses anything that is not a plain or `US$` dollar amount, because storing
  844.41 instead of 649.95 is a 30% error that nothing downstream can detect.
  Set Amazon's currency to USD once via *Change Language & Currency Settings*;
  it persists in the browser profile.
- **A price must be believable next to the last one.** `ingest` rejects anything
  more than 60% away from the previous observation unless `--force` is passed.
  That catches a shipping fee, an accessory price, or a missing decimal point.

Expect a **90-day warm-up** before the radar can defend a "rare price" claim.
Before then the history gate rejects every product, which is the correct
answer — a two-week-old median is not a baseline.

`fetch` (Keepa) remains available if a key ever exists, but it is not on the
critical path and nothing here requires it.

**Stage 2 — authorised.** The Amazon Creators API (the successor to PA-API 5).
Requires an approved Associates account **and 10 qualifying sales in a trailing
30 days**. Only then may a price be shown on a public page.

That sequencing is the whole point: the channel earns the 10 sales that unlock
the API that makes the website possible. Applying for the programme with a thin
site is the one mistake that cannot be undone — a rejected application is not
reassessable.

---

## Compliance rules encoded here

1. **No price claims from unofficial sources.** `claimMode` is `observed` unless
   `--verified` is passed, and every output carries a warning banner and the
   requirement to re-check in SiteStripe.
2. **No paid-traffic assumptions.** Since 14 April 2026, purchases from paid or
   boosted ads are disqualified. The funnel model assumes organic reach only.
3. **Disclosure on every artefact.** "As an Amazon Associate I earn from
   qualifying purchases."
4. **Superlative scanner.** `scanCopy()` flags phrases like "lowest price ever"
   and "price error" for review.
5. **Placeholder ASINs are flagged.** Any entry with `verified: false` falls back
   to a tagged search link instead of a `/dp/` link. The current catalogue has
   none: every ASIN was resolved from Amazon and read back from its product page.

### What building the catalogue actually taught us

The first catalogue was written from memory, and **7 of its 25 products are not
sold on Amazon at all** — the Breville Dual Boiler BES920, Profitec GO, Fellow
Ode Gen 2, Niche Zero, Fellow Stagg EKG, Ooni Koda 16, and ThermoWorks ThermoPop.
Those brands are direct-to-consumer or specialty-retailer only. A second,
Rancilio Silvia Pro X, is listed at $449.95 against a ~$1,800 street price, which
is not a number to build a pricing model on, so it was dropped too.

A catalogue assembled from "best espresso machines" lists will therefore contain
products you cannot earn from. The current 23 were resolved by searching Amazon
for each model number, then reading the product page back to confirm the ASIN
matches the intended item.

---

## Not built yet

- **No history yet.** Day 1 was collected by hand from the browser on 2026-12-13:
  29 ASINs, real USD buy-box prices, merchant recorded. The radar stays silent for
  roughly 90 days while a baseline accumulates; that is the gate working, not a bug.
  `node src/cli.js pending` lists what today still needs.
- **24 more guides.** Sixteen are written, ten of them head-to-head comparisons
  with both products verified and linkable. Bakeware and storage now have
  catalogue entries; the remaining clusters are small appliances depth and
  seasonal (gifting, back to school).
- **Not deployed.** `site/build.js` refuses a subpath domain because every internal
  link is root-relative. `DEPLOY.md` has the free paths (GitHub Pages, Netlify Drop).
- **No contact address on the About page.** It needs a real email before the
  Associates application; absent contact details are a plausible reason to decline.
- **No publisher.** Telegram/push delivery is still manual: copy
  `output/YYYY-MM-DD-telegram.txt` and post it.
- **No email capture**, deliberately: Amazon requires approval before links go
  into email.
