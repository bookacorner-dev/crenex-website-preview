# Image delivery — public Crenex website

## Scope and preserved sources

This technical change starts from `fa8cae0118ee9009380da15e1151cf8e83f6c419`.
It changes image delivery in eight existing HTML files. Text, titles, metadata,
alt text, links, CSS, scripts, the form, consent, video and captions are unchanged.
Original PNG and JPEG files remain in place with their original bytes.

The new files are derivatives in `assets/optimized/`. They are not new artwork.
`docs/image-delivery-manifest.json` records both source and derivative hashes,
dimensions, sizes and checks. No change to sitemap dates is appropriate for this
delivery-only change.

## Lossless logos

Six PNG logos are now delivered as WebP on Home, Customers and Integrations.
Decoded RGBA pixels and natural dimensions are exactly identical to the sources,
including transparency. No resize or color conversion is applied.

- Original unique image bytes: **53,310**.
- New unique image bytes: **28,592**.
- Saving: **24,718 bytes (46.4%)** when all six unique logos are requested.

There are 23 affected image elements, including the repeated marquee images;
the repeated elements must not be counted as additional unique download savings.
Their intrinsic width/height attributes are provided. Existing CSS still defines
their rendered dimensions. WebP is already used elsewhere in this website.

## Conservative adaptive photographs on Home

The five Home carousel photos gain a 960 × 543 WebP alternative. It is generated
from the entire decoded original frame by Lanczos resizing, then WebP quality 95.
There is **no crop, retouching or generated content**. This photographic variant
is **not pixel-exact/lossless**: compared with the resized original, measured PSNR
is 39.90–42.45 dB and mean absolute RGB error is 1.37–1.73 on a 0–255 scale.
Those measures bound encoding changes; they do not replace visual review.

The `<picture>` source is selected only at device pixel ratio ≤ 1 and either:

- viewport width ≤ 640 CSS px; or
- viewport width 641–1440 CSS px and height ≤ 922 CSS px.

Other cases, including dense mobile screens and larger screens, use the unchanged
original 1414 × 800 JPEG through the fallback `<img>`. Browsers without WebP or the
matching media feature also retain that original. Existing loading and priority
attributes remain on the image; no duplicate image preload is introduced.

### Why the media conditions are conservative

On mobile, the carousel photo is 470 CSS px high. `object-fit: cover` therefore
needs about 831 source pixels across the original frame even when its visible
box is much narrower. Selecting a 720-pixel image from viewport width alone would
understate that requirement.

On desktop, carousel height is `clamp(420px, 100svh - 420px, 640px)`. At the maximum
eligible height of 922 px, the card is 502 px high. Including the largest existing
1.08 image scale requires 542.16 source pixels vertically at DPR 1, within the
543-pixel derivative. The maximum active-card width in the eligible range is also
within 960 pixels, including that scale. Higher DPR always keeps the original.

The photographs on the five vertical pages keep their existing JPEG sources;
their taller, content-dependent heroes cannot safely use this Home-only bound.
All ten hero `<img>` elements receive their original 1414 × 800 dimensions.

### Transfer scope

For eligible screens requesting all five Home photographs:

- Original unique image bytes: **1,167,804**.
- Adaptive unique image bytes: **854,118**.
- Saving: **313,686 bytes (26.9%)**.

These are source transfer sizes, not a measured total page-load reduction. Native
lazy-loading, cache state, viewport and browser source selection affect which
resources are actually requested. Dense screens only gain the lossless-logo
saving in this change. A second JPEG download can occur if the viewport later
crosses a source-selection boundary; the original fallback is retained for
appropriate resolution.

## Reproduction and verification

Use a development environment with Pillow (not required by the deployed site):

```bash
python3 docs/build_image_variants.py
python3 docs/build_image_variants.py --check
python3 docs/assemble_media.py
python3 docs/check_seo.py
python3 docs/check_release.py
python3 -m unittest discover -s docs -p 'test_release_markup.py'
node --test docs/check_strips_runtime.cjs
```

The generator never overwrites originals. `--check` verifies source and derivative
hashes, dimensions, lossless logo pixels and the reviewed photograph error bound.
The static SEO check also checks the `<source srcset>` resources. The release gate
continues to protect historical URLs, blog content/assets, analytics, form, video
and routing.

The release parser now scopes video `<source>` and `<track>` elements to their
`<video>` ancestor. A picture's image source must not count as a video source.
Three contract tests cover mixed pictures/videos, misplaced media children and
an additional unapproved video source. The required single approved video source
and captions are unchanged; no migration baseline is relaxed or regenerated.

The implementation evidence additionally compares all 28 HTML files to the base,
normalizing only the exact new picture wrappers, the six logo source replacements
and the 33 new image width/height pairs. All remaining bytes must be identical.

## Measurement limits and review before publication

The live Home and five original photos were fetched once and matched the source
checkout. Photos already had a one-year cache lifetime. The existing WebP assets
had a one-week lifetime, so `.htaccess` now explicitly gives `image/webp` the same
one-year expiry as JPEG/PNG. Check the effective response headers after deployment.
Future replacements must use a new asset URL when their bytes change.
A single unauthenticated PageSpeed API request returned HTTP 429 (quota exhausted).
The public PageSpeed UI subsequently returned a pre-publication reference on
2026-12-03 at 15:35 Madrid: mobile 90 (LCP 3.632 s, TBT 0 ms, CLS 0.009) and desktop
99 (LCP 0.721 s). This is one lab run of the previous release, not evidence that
this image change improved performance. Field Core Web Vitals data was unavailable.

Before publication, visually compare Home's carousel and logos at DPR 1 and a
dense mobile viewport, and the unchanged-source vertical heroes. Check that the
carousel still switches and the picture wrapper does not change geometry. After
publication, the existing production guard and routing checks apply; measure PSI
again if available. The earlier estimated 869 KiB opportunity is not reported as
realized, and no LCP, ranking or conversion improvement is promised.
