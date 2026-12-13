# Publishing the site, for $0

The site is static HTML. It needs a host, not a server. Two free routes work; both
require the site to sit at a **domain root**, because every internal link is
root-relative (`/guides/`, not `../guides/`). A GitHub *project* page
(`user.github.io/repo/`) will break navigation, and `site/build.js` refuses to
build a subpath domain rather than ship broken links.

The repository is already configured for `https://worthfullprice.github.io`, and
the About page carries the contact address. If you choose a different account
name, change both before pushing.

## Step 0 — check the domain

`site/config.json` should say:

```json
"domain": "https://worthfullprice.github.io"
```

This sets the canonical URL, Open Graph URLs, sitemap, RSS and `robots.txt`. If it
is wrong, search engines are told the wrong address for every page. Then:

```bash
node site/build.js
```

The build prints the domain it used and warns if it still looks like a
placeholder.

## Route A — GitHub Pages (free, automatic)

The site must live at a root address, so the repository name decides the URL.
GitHub serves `<account>.github.io` from a repository of exactly that name, where
`<account>` is a user or an organisation.

Use an **organisation** for the brand name. GitHub allows one free personal
account per person; a second personal account for a business violates that rule,
while a free organisation is the sanctioned way to get the brand URL.

1. Sign in at <https://github.com> with your existing account.
2. Open <https://github.com/organizations/plan> and choose **Free**.
3. Organisation name: `worthfullprice`. Use the site's contact address as the
   organisation email.
4. Inside the organisation, create a **public** repository named exactly
   `worthfullprice.github.io` — empty, no README, no .gitignore.
5. Push this folder. With GitHub Desktop: *Add local repository* → this folder →
   *Publish*. From a terminal:

   ```bash
   git remote add origin https://github.com/worthfullprice/worthfullprice.github.io.git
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
8. The site is live at `https://worthfullprice.github.io`.

If you would rather use your personal account, name the repository
`<your-username>.github.io`, set `site/config.json` to
`https://<your-username>.github.io`, and change the contact address in
`site/content/pages/about.md`. Everything else is identical.

The workflow lives in `.github/workflows/pages.yml`. It has no dependencies to
install, so it takes about a minute.

## Route B — Netlify Drop (free, no repository)

Fastest way to get a URL in front of you:

1. Set `site/config.json` domain to `https://<something>.netlify.app`.
2. `node site/build.js`
3. Drag the `dist` folder onto <https://app.netlify.com/drop>.
4. Create a free account to keep the site. Rename the site in *Site settings* if
   you want a better subdomain, and update `site/config.json` to match.

No deploy automation this way; re-drag after changes. Fine for the first week,
less fine once you are publishing weekly.

## After the first deploy

1. **Google Search Console** (free): add the property, verify with the HTML tag
   (paste it into `site/public/` or the layout `<head>`), submit
   `https://worthfullprice.github.io/sitemap.xml`. This is how pages get indexed
   at all — without it you are waiting for Google to find you by luck.
2. **Bing Webmaster Tools** (free): same, and it feeds DuckDuckGo.
3. Open the live site on a phone and click three links. Root-relative links are
   the thing that breaks when the domain changes.
4. Check that `robots.txt` and `sitemap.xml` load and contain the real domain.

## Before applying to Amazon Associates

The application is one-shot: a rejection is not an invitation to reapply later.
Do not spend it early.

- **10 or more original posts.** There are 16.
- **A working contact address.** Set: `worthfullprice@gmail.com`, linked from the
  About page. Reviewers look for a way to reach the person behind the site, and
  its absence is a plausible reason to decline.
- **The disclosure page live**, saying you earn from qualifying purchases.
- **A site that has been live and indexed for a while.** A domain registered
  yesterday with sixteen posts reads as a link farm. Weeks of indexed pages and
  a Search Console record of impressions read as a real site.
- **No placeholder tags.** Already enforced: links are untagged until
  `affiliateTag` is a real tag, and untagged links are ordinary Amazon links.

## The one thing worth paying for, eventually

`worthfullprice.github.io` works and costs nothing. `worthfullprice.com` was
unregistered when this was written — check it again, and if it is still free,
roughly $10–12 a year is the highest-return purchase in this project: it is what
separates a site that looks like a business from one that looks like a weekend.
It is not required to start, and it is not required to earn. Buy it once the site
has traffic worth protecting.
