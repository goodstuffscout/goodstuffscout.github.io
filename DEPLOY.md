# Publishing the site, for $0

The site is static HTML. It needs a host, not a server. Every internal link is
root-relative (`/guides/`, not `../guides/`), so the site must sit at a **domain
root**. `site/build.js` refuses to build a subpath domain rather than ship broken
links.

The target is `https://goodstuffscout.github.io`, served by GitHub Pages from the
organisation `goodstuffscout`, repository `goodstuffscout.github.io`. No domain
purchase is needed; HTTPS is free and automatic.

## Step 0 — check the domain in config

`site/config.json` should say:

```json
"domain": "https://goodstuffscout.github.io"
```

This sets the canonical URL, Open Graph URLs, sitemap, RSS and `robots.txt`. If it
is wrong, search engines are told the wrong address for every page. Then:

```bash
node site/build.js
```

The build prints the domain it used and warns if it still looks like a
placeholder.

## Step 1 — GitHub Pages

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
8. The site is live at `https://goodstuffscout.github.io`.

If you would rather use your personal account, name the repository
`<your-username>.github.io`, set `site/config.json` to
`https://<your-username>.github.io`, and change the contact address in
`site/content/pages/about.md`. Everything else is identical.

The workflow lives in `.github/workflows/pages.yml`. It has no dependencies to
install, so it takes about a minute.

## After the first deploy

1. **Google Search Console** (free): add a **URL-prefix** property for
   `https://goodstuffscout.github.io/`. A Domain property needs DNS control you
   do not have on a github.io address, so use URL prefix.
2. Verify with the **HTML file** method: download the file Google gives you,
   put it in `site/public/`, rebuild, commit, push. The build copies that folder
   to the root of `dist/`, so the file ends up at the URL Google checks.
3. Submit `https://goodstuffscout.github.io/sitemap.xml`. This is how pages get
   indexed at all — without it you are waiting for Google to find you by luck.
4. **Bing Webmaster Tools** (free): add the site, or import it from Search
   Console. Bing feeds DuckDuckGo.
5. Open the live site on a phone and click three links. Root-relative links are
   the thing that breaks when the domain changes.
6. Check that `robots.txt` and `sitemap.xml` load and contain
   `goodstuffscout.github.io`.

## Before applying to Amazon Associates

The application is one-shot: a rejection is not an invitation to reapply later.
Do not spend it early.

- **10 or more original posts.** There are 16.
- **A working contact address.** Set: `goodstuffscout@gmail.com`, linked from the
  About page. Reviewers look for a way to reach the person behind the site, and
  its absence is a plausible reason to decline.
- **The disclosure page live**, saying you earn from qualifying purchases.
- **A site that has been live and indexed for a while.** A site published
  yesterday with sixteen posts reads as a link farm. Weeks of indexed pages and
  a Search Console record of impressions read as a real site.
- **No placeholder tags.** Already enforced: links are untagged until
  `affiliateTag` is a real tag, and untagged links are ordinary Amazon links.

## If you buy a domain later

Nothing in the site hardcodes the address except `site/config.json`. Buy the
domain, then:

1. Change `domain` in `site/config.json`, rebuild, push.
2. At the DNS provider, add four `A` records for `@` pointing to
   `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`,
   and a `CNAME` for `www` pointing to `goodstuffscout.github.io`. Keep the
   records unproxied if the DNS host offers a proxy.
3. In the repository: **Settings → Pages → Custom domain**, enter the domain,
   save, then tick **Enforce HTTPS** once the check passes.

That is the entire migration. The github.io address remains a working alias.
