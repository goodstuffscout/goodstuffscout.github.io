# Publishing the site, for $0

The site is static HTML. It needs a host, not a server. Two free routes work; both
require the site to sit at a **domain root**, because every internal link is
root-relative (`/guides/`, not `../guides/`). A GitHub *project* page
(`user.github.io/repo/`) will break navigation, and `site/build.js` refuses to
build a subpath domain rather than ship broken links.

## Step 0 — set the domain first

Edit `site/config.json`:

```json
"domain": "https://yourname.github.io"
```

This sets the canonical URL, Open Graph URLs, sitemap, RSS and `robots.txt`. If it
is wrong, search engines are told the wrong address for every page.

Then rebuild and check that the warning is gone:

```bash
node site/build.js
```

## Route A — GitHub Pages (free, automatic)

1. Create a GitHub account if you do not have one.
2. Create a **public** repository named exactly `<your-username>.github.io`
   — for example `raymond.github.io`. That name is what makes it serve from the
   root instead of a subpath.
3. If you have GitHub Desktop: *Add local repository* → this folder → *Publish*.
   Otherwise, from this folder:

   ```bash
   git remote add origin https://github.com/<your-username>/<your-username>.github.io.git
   git push -u origin main
   ```

   Over HTTPS you will need a personal access token instead of a password
   (GitHub → Settings → Developer settings → Personal access tokens → Fine-grained,
   with *Contents: read and write* on this repository).
4. In the repository: **Settings → Pages → Build and deployment → Source:
   GitHub Actions**.
5. Push anything, or run the workflow manually from the **Actions** tab. The
   workflow runs the tests, builds `dist/`, and publishes it. If a test fails,
   nothing deploys.
6. The site is live at `https://<your-username>.github.io`.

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
   `https://your-domain/sitemap.xml`. This is how pages get indexed at all —
   without it you are waiting for Google to find you by luck.
2. **Bing Webmaster Tools** (free): same, and it feeds DuckDuckGo.
3. Open the live site on a phone and click three links. Root-relative links are
   the thing that breaks when the domain changes.
4. Check that `robots.txt` and `sitemap.xml` load and contain the real domain.

## Before applying to Amazon Associates

The application is one-shot: a rejection is not an invitation to reapply later.
Do not spend it early.

- **10 or more original posts.** There are 13.
- **A working contact address.** Not built yet — it needs a real email from you.
  Put it on the About page. Reviewers look for a way to reach the person behind
  the site, and its absence is a plausible reason to decline.
- **The disclosure page live**, saying you earn from qualifying purchases.
- **A site that has been live and indexed for a while.** A domain registered
  yesterday with thirteen posts reads as a link farm. Weeks of indexed pages and
  a Search Console record of impressions read as a real site.
- **No placeholder tags.** Already enforced: links are untagged until
  `affiliateTag` is a real tag, and untagged links are ordinary Amazon links.

## The one thing worth paying for, eventually

`yourname.github.io` works and costs nothing. A registered domain costs roughly
$10–12 a year and is the highest-return $10 in this project: it is what separates
a site that looks like a business from one that looks like a weekend. It is not
required to start, and it is not required to earn. Buy it once the site has
traffic worth protecting.
