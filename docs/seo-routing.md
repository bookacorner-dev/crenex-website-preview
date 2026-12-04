# SEO routing and crawl checks

## Scope

The canonical site remains `https://crenex.io`, with its existing `.html` page URLs.
The routing repairs cover reviewed React and WordPress legacy routes without
renaming the current public pages.

The inventory in `seo-redirects.json` records **50 finite source-to-destination
mappings**. These cover the original 28 aliases, 12 malformed nested paths from
Search Console, the AI proposal alias, six historical recoveries, the Demo and
Privacy aliases and the advertising resource linked from MRI’s partner directory.

The original React routes were checked against
`bookacorner-dev/crenex-landing/src/App.jsx`. Their mappings remain unchanged,
including `/industries/offices`. This recovery does not infer a different
destination for those existing routes from their names alone.

## Historical recovery reviewed on 2026-12-03

The August SEO audit recorded these old WordPress URLs and their proposed
successors. The December follow-up found all ten sampled historical paths still
returning 404. Five article successors and one commercial successor have enough
documentary and current-content evidence to add explicit redirects:

| Legacy path, with or without trailing slash | Canonical destination | Evidence and confidence |
| --- | --- | --- |
| `/malls` | `/specialty-leasing.html` | Medium: the August audit treated it as a shopping-centre commercial landing and mapped it to Industries. The new dedicated Specialty page now covers that operator, inventory, licences, amendments and charges. |
| `/blog-crenex-mri-official-partnership` | `/blog/crenex-and-mri-software-official-partners-in-short-term-leasing-management.html` | High: documented successor for the same Crenex–MRI partnership announcement. |
| `/blog-checklist-shopping-mall-ready-for-digital-transformation` | `/blog/checklist-is-your-shopping-mall-ready-for-digital-transformation.html` | High: documented successor with the same shopping-mall readiness question and checklist format. |
| `/blog-guide-to-optimizing-lease-management-shopping-centers` | `/blog/complete-guide-to-optimizing-lease-management-in-shopping-centers.html` | High: documented successor for the same lease-management guide and audience. |
| `/trends-short-term-leasing-market-insights-2025` | `/blog/trends-in-the-short-term-leasing-market-key-insights-for-2026.html` | Medium-high: the August report explicitly describes the 2026 edition as the successor to this post; the current article retains its trends function. |
| `/casual-mall-leasing-australia-outlook-trends-2025` | `/blog/casual-mall-leasing-in-australia-2026.html` | Medium-high: documented successor edition for the same Australian casual-mall-leasing outlook. |

The full bodies of the ten old pages have not been recovered. Confidence concerns
documented and functional succession, not identical wording. The current six
destinations were fetched on 2026-12-03: all returned 200 directly, declared their
own canonical URL and allowed indexation. That verifies technical suitability;
it does not assert inclusion in Google's index or recovered traffic.

The `/malls` choice is deliberate: Specialty is now the dedicated commercial
landing for that operation. Industries remains a relevant use-case page, but the
recovery goes directly to the specific current destination. The five article
URLs remain unchanged; their editorial corrections are a separate part of the
SEO work.

### Four sampled paths retain a real 404

| Path | Why no redirect is added yet |
| --- | --- |
| `/how-data-is-transforming-casual-mall-leasing/` | The old report grouped it with the Australia outlook without preserving the article body. A market outlook is not a demonstrated replacement for a focused article on operational use of data. |
| `/why-are-pop-up-stores-successful-wherever-they-go/` | The report mentions an unspecified equivalent. None of the six current articles has that precise explanatory purpose; a national market outlook or commercial landing is insufficient evidence. |
| `/anuncia-tu-espacio-pop-up/` | The historical Spanish body and action are missing. It may have offered direct space publication; the current Listing page sells catalogue software to operators. Functional equivalence needs evidence, beyond the related vocabulary. |
| `/implementacion/` | The historical Spanish implementation content is missing. The current Platform overview does not establish a replacement for implementation or onboarding instructions. |

These are pending recovery decisions, not declarations that the content had no
value or was permanently retired. A WordPress export, archived body or backup,
with any available historical links and performance, can support a later
restoration or consolidation. A language change alone would not rule out a
valid successor. No generic Home/blog redirect or new 410 is introduced.

Evidence: the SEO audit dated 2026-08-11, sections 3.2, 5, 8 and Appendix A; the
2026-12-02 migration plan's blog-preservation inventory; the ten-path HTTP sample
and current destination fetches from the 2026-12-03 audit. The implementation
audit retains the per-URL decision and live-response records.

### Two additional functional aliases reviewed on 2026-12-03

The wider history review found eight more exact retired paths in Appendix A of
the August audit. Two have explicit documentary successors and a verifiable
current function:

| Legacy path, with or without trailing slash | Canonical destination | Evidence and confidence |
| --- | --- | --- |
| `/crenex-demo` | `/demo.html` | Medium: the August audit explicitly maps this exact source to Demo. The Wayback availability API identifies a capture dated 2025-04-20 22:55:34 UTC. The current page offers a Crenex demonstration request, returned 200 directly, declares its own canonical and allows indexing. |
| `/privacy-policies` | `/privacy-policy.html` | Medium: the August audit explicitly maps this exact source to Privacy Policy. The Wayback availability API identifies a capture dated 2026-01-14 01:41:58 UTC. The current Crenex privacy policy returned 200 directly, declares its own canonical and allows indexing. |

The source URLs returned true 404 responses during this review. Their archived
bodies could not be retrieved: the replay service returned connection/time-out
errors. The availability metadata confirms a capture reference, not its body or
the identity of historical text, form fields, legal clauses or language. These
two mappings rely on the documented successor plus the verified current function.
They do not change either destination page or its form behavior.

The other six newly reviewed paths remain unresolved and retain 404:
`/blog-system-integration-real-estate-magagement/`,
`/blog-3-trends-2025-short-term-leasing-shopping-centres/`, `/contact-us/`,
`/customer-support/`, `/bac-cbre/` and `/short-term-leases/`. Together with the four
sampled paths above, ten historical content/function decisions still need more
evidence. In particular, general contact or customer support is not assumed to be
replaced by the sales demo form. No wildcard, generic Home/blog redirect or new
410 is introduced.

The consolidated audit identifies 92 distinct public paths, including current
pages, aliases, retired content and taxonomies. This is not a reconstruction of
the 136-item raw Wayback inventory claimed in August: that export and its
companion redirect file were not recovered. Queries and slash variants are
preserved as evidence without counting them as separate content pages.

## Advertising resource linked by MRI on 2026-12-04

MRI’s public Crenex partner profile links its “Crenex for advertising” resource
to `https://crenex.io/advertising/`. That address returned 404. The current
Industries page has an “Advertising spaces” section covering inventory, campaign
windows, pricing and bookings. It is also the established destination of
`/industries/advertising`. The new finite rule sends `/advertising` with or
without a trailing slash straight to that canonical page and preserves query
parameters. The published profile establishes the intended commercial use.
[Source on MRI Software](https://www.mrisoftware.com/partners/crenex/)

## Behaviour

- Known legacy routes return a permanent **301** directly to the HTTPS canonical
  destination. Extensionless routes work both with and without a trailing slash.
- Query strings, including campaign parameters, survive redirects.
- `/blog` and `/blog/` redirect to `/blog.html`, before the physical directory can
  return an error or trigger an extra redirect.
- `/index.html` redirects to `/`. `THE_REQUEST` prevents a loop when the server
  internally resolves the home page to its index file.
- Unknown routes retain **404**, displaying `404.html` instead of the home page.
  The error page is `noindex,follow`, has no canonical pointing to a content page,
  and is excluded from the sitemap.
- HTML navigation, resources and dynamic product screenshots use root-relative
  URLs. Shared JavaScript preserves active-menu highlighting and has a new cache
  version in the HTML references.
- The sitemap contains 27 canonical pages after the December launch. Redirect
  sources are not added as canonical URLs. Update `lastmod` only for real,
  significant changes, using reliable per-page dates.
- `robots.txt` already permits crawling and points to the correct sitemap; it is
  unchanged. Existing security headers remain in place.

## Validation

```sh
python3 docs/check_seo.py
python3 docs/check_release.py
node --check assets/js/app.js
python3 docs/check_seo.py --base-url https://crenex.io
```

The static check validates sitemap coverage, unique canonicals, Open Graph URLs,
indexability, local links, anchors, assets and redirect destinations. It runs on
pull requests and pushes to `main`.

The finite redirect parser must agree exactly with `seo-redirects.json`, including
the 49 earlier mappings and the advertising resource linked by MRI. Check both
trailing-slash forms, query preservation, final destinations and the ten unresolved
historical paths above. The production guard retains its four sampled 404 checks;
it is not a full historical URL census.
The reviewed release baseline and count must be updated with this intentional
change before the full release gate passes.

Historical validation: before publication on 2026-09-27, the then-current 28-map
inventory passed 83 redirect requests against Apache 2.4.62 using the actual
`.htaccess` over local HTTPS, plus a HEAD request, 20 canonical pages, four unknown
routes, robots.txt and sitemap.xml. Five additional HTTP/www normalization checks
passed. Those earlier results do not validate later additions automatically.

Production uses Hostinger/LiteSpeed, so repeat the HTTP check after deployment.
Before this change, live `/solutions/crm/` returned 404 with home-page content,
and `/blog/` returned 403. Both crawl files were already accessible with 200.

## Publishing and rollback

Follow `deploy-runbook.md`: feature branch → PR → `main` → `build` → Hostinger.
Tests and this inventory live under `docs/`, which the deployment already excludes.
After publishing, check HTTP responses as well as the deployment job: the GitHub
job finishing is not proof that Hostinger has served the updated files.
Rollback is a revert of this change on `main`, using the same deployment pipeline.
