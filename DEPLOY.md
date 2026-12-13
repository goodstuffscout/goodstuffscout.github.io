# Publishing the site, for ~$11 a year

The site is static HTML. It needs a host, not a server. Every internal link is
root-relative (`/guides/`, not `../guides/`), so the site must sit at a **domain
root**. `site/build.js` refuses to build a subpath domain rather than ship broken
links.

The target is `https://goodstuffscout.com`, served by GitHub Pages from the
organisation `goodstuffscout`, repository `goodstuffscout.github.io`. Hosting is
free; the only cost is the domain.

**Buy the domain before the first deploy.** Canonical URLs, Open Graph tags,
`sitemap.xml` and RSS all point at `goodstuffscout.com`. Publishing with that
domain unregistered tells Google to index an address someone else can claim.

## Step 0 — check the domain in config

`site/config.json` should say:

```json
"domain": "https://goodstuffscout.com"
```

If you decide not to buy the domain, change it to
`https://goodstuffscout.github.io` instead and skip step 2. Never leave it
pointing at a domain you do not own.

```bash
node site/build.js
```

The build prints the domain it used and warns if it still looks like a
placeholder.

## Step 1 — buy the domain

`goodstuffscout.com` was unregistered when this was written. Check again:

- **Cloudflare Registrar** — <https://dash.cloudflare.com> → Domain Registration.
  About $11.17/year, sold at wholesale, renews at the same price. Free DNS, free
  WHOIS privacy.
- **Spaceship** — about $9.08 for the first year, $10.18 after.

Do not buy a "website builder" bundle; you need the domain and DNS, nothing else.
After purchase, add the domain to Cloudflare and note the two nameservers it
assigns — you will paste them into the registrar.

## Step 2 — GitHub Pages

GitHub serves `<account>.github.io` from a repository of exactly that name,
where `<account>` is a user or an organisation.

Use an **organisation** for the brand. GitHub allows one free personal account
per person; a second personal account for a business violates that rule, while a
free organisation is the sanctioned way to get a brand-owned root URL.

1. Sign in at <https://github.com> with your existing account.
2. Open <https://github.com/organizations/plan> and choose **Free**.
3. Organisation name: `goodstuffscout`. Use the site's contact address as the
   organisation email.
4. Inside the organisation, create a **public** repository named exactly
   `goodstuffscout.github.io` — empty, no README, no .gitignore.
5. Push this folder. From a terminal:

   ```bash
   git remote add origin https://github.com/goodstuffscout/goodstuffscout.github.io.git
   git push -u origin main
   ```

   Over HTTPS you need a personal access token instead of a password
   (GitHub → Settings → Developer settings → Personal access tokens →
   Fine-grained, with *Contents: read and write* on this repository).
6. In the repository: **Settings → Pages → Build and deployment → Source:
   GitHub Actions**.
7. Push anything, or run the workflow manually from the **Actions** tab. The
   workflow runs the tests, builds `dist/`, and publishes it. If a test fails,
   nothing deploys.
8. The site is temporarily live at `https://goodstuffscout.github.io`. Confirm it
   loads before attaching the domain.

If you would rather use your personal account, name the repository
`<your-username>.github.io`, set `site/config.json` to
`https://<your-username>.github.io`, and change the contact address in
`site/content/pages/about.md`. Everything else is identical.

The workflow lives in `.github/workflows/pages.yml`. It has no dependencies to
install, so it takes about a minute.

## Step 3 — attach the domain

Do the DNS first, then tell GitHub about the domain; GitHub checks DNS when you
save, and the check fails if the records are not there yet.

At Cloudflare → DNS → Records, for the `goodstuffscout.com` zone:

| Type | Name | Content | Proxy |
|---|---|---|---|
| A | `@` | `185.199.108.153` | DNS only |
| A | `@` | `185.199.109.153` | DNS only |
| A | `@` | `185.199.110.153` | DNS only |
| A | `@` | `185.199.111.153` | DNS only |
| CNAME | `www` | `goodstuffscout.github.io` | DNS only |

Then in the repository: **Settings → Pages → Custom domain**, enter
`goodstuffscout.com`, save. When the check goes green, tick **Enforce HTTPS**.
Certificate issuance can take up to 24 hours; the site is reachable over plain
HTTP in the meantime.

Leave the Cloudflare proxy (orange cloud) **off** for these records. Proxying
GitHub Pages breaks certificate issuance.

Once both the apex and `www` records exist, GitHub redirects one to the other
automatically, so `www.goodstuffscout.com` and `goodstuffscout.com` do not become
two competing copies.

## After the first deploy

1. **Google Search Console** (free): add a **Domain** property, verify with the
   DNS TXT record Cloudflare offers, and submit
   `https://goodstuffscout.com/sitemap.xml`. This is how pages get indexed at
   all — without it you are waiting for Google to find you by luck.
2. **Bing Webmaster Tools** (free): same, and it feeds DuckDuckGo.
3. Open the live site on a phone and click three links. Root-relative links are
   the thing that breaks when the domain changes.
4. Check that `robots.txt` and `sitemap.xml` load and contain
   `goodstuffscout.com`.
5. Confirm `https://www.goodstuffscout.com` redirects to the apex, or the other
   way round — but only one of them.

## Before applying to Amazon Associates

The application is one-shot: a rejection is not an invitation to reapply later.
Do not spend it early.

- **10 or more original posts.** There are 16.
- **A working contact address.** Set: `goodstuffscout@gmail.com`, linked from the
  About page. Reviewers look for a way to reach the person behind the site, and
  its absence is a plausible reason to decline.
- **The disclosure page live**, saying you earn from qualifying purchases.
- **A site that has been live and indexed for a while.** A domain registered
  yesterday with sixteen posts reads as a link farm. Weeks of indexed pages and
  a Search Console record of impressions read as a real site.
- **No placeholder tags.** Already enforced: links are untagged until
  `affiliateTag` is a real tag, and untagged links are ordinary Amazon links.

## If you change your mind

Moving to another domain later is one config change, one rebuild, and a new
custom domain in Settings → Pages. Nothing in the site hardcodes the address
except `site/config.json`.
