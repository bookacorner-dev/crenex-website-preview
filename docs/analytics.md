# Website measurement

GA4 property: **Crenex — Website**, `556151138`, in BookACorner account `301350676`.
Web stream: **Crenex Website**, `15855209878`, `https://crenex.io`.
Public measurement ID: `G-MYNTDFN8VX`.

`assets/js/analytics.js` only loads the Google tag on the production hostname after the visitor allows analytics. Rejecting keeps the tag unloaded. The footer preferences control allows withdrawal; this disables collection, removes this site's GA cookies and attribution context, and reloads the page to remove the tag's listeners.

Consent preference and GA cookies expire after 180 days. Attribution lasts up to 30 minutes of inactivity in session storage. Page locations use canonical URLs without queries or fragments; referrers are reduced to origins. Only short campaign codes are accepted. Form field values are never passed to Analytics.

## Traffic source handling

Only explicitly supplied, validated `utm_source`, `utm_medium` and `utm_campaign` values can become `campaign_source`, `campaign_medium` and `campaign_name` overrides. Missing campaign fields are omitted, not filled from a referrer. Untagged Google, Bing, partner and direct entries therefore leave campaign attribution to GA4 using the permitted referrer origin and its own session state. The resulting source/medium and channel still need verification in the correct property; this code change does not prove that the previous channel was wrong or repair historical reports.

After consent, permitted entry context is saved under `crenex.analytics.source.v2` for up to 30 minutes of inactivity. Explicit campaigns and the first consented landing page survive internal navigation and the form-provider return. A new explicit campaign or external entry replaces earlier context. FormSubmit is not treated as an acquisition source. An untagged external entry does not inherit manual campaign overrides from an earlier visit.

For this local context, activity means a consented page load or one of the existing allowlisted events below. A current accepted event renews only context that is still less than 30 minutes old, preserving its landing page, campaign and referrer. Reading `crenexAnalytics.attribution()` checks expiry without renewing the timestamp. At 30 minutes or more, the next read or accepted event clears expired context from memory and session storage; the getter returns no attribution fields. Events continue after expiry, but they do not reconstruct context from the old document's entry URL or referrer. A newly loaded page can establish context from its own entry; an internal or provider return cannot recover an expired source. Unsupported events and activity without consent do not renew context. The same expiry check applies to in-memory context when storage is blocked.

This timeout governs the website's local attribution context. It does not withdraw consent, clear GA cookies, restart the Google tag, or change GA4's processed session attribution. The consent preference keeps its separate 180-day lifetime.

The form receives a validated campaign source/medium when explicitly tagged. Otherwise it receives the observed referrer hostname, with the medium omitted because a hostname alone is not a verified acquisition medium or GA4 channel. A direct entry without a referrer uses `(direct)` / `(none)`. An internal or provider entry with no stored context remains unclassified. These form fields are observed website context, not a copy of GA4's processed attribution.

The page's permitted campaign codes and referrer origin are held in memory so consent granted later on that same page does not lose them if another script cleans the URL. No acquisition context is persisted before consent. If a visitor leaves an unconsented page and grants consent on another, the earlier landing/campaign cannot be recovered; it is not guessed. Events that happened before consent are not replayed, including a confirmed form return followed by consent on the receipt page.

The v1 context is discarded because it did not distinguish explicit campaign fields from inferred source/medium. A visitor mid-session at deployment may lose the old form-attribution context; the consent choice, functional form receipt and existing GA cookies remain unchanged. Current-page UTMs are retained. Malformed, expired or future stored context is ignored, and blocked storage never prevents the form or current-page consented measurement from working.

## Events

- `page_view`: one explicit page view per page load after consent.
- `demo_cta_click`: a link to the demo; placement is header, footer or content.
- `demo_form_start`: first form input.
- `demo_submit_attempt`: a valid submission attempt from the public demo form, before the server saves the request.
- `demo_form_offline`: submission blocked because the browser reports no connection.
- `generate_lead`: the visitor returns from the Crenex demo endpoint after storage, with a reference matching the recent submission in the same tab. A refresh does not count again.

`generate_lead` measures the consented browser confirmation. The server stores requests independently of analytics consent and email delivery. Consult the private request record for receipt, and the sales mailbox for delivery. Visitors who reject analytics or return without a matching recent tab reference do not contribute to this event. Browser extensions may also block measurement.

Configuration verified in GA4 on 3 December 2026: `generate_lead` is a key event with counting set to once per event. The event-scoped custom dimension **Ubicación del CTA** is registered for the existing `placement` parameter. Allow 24–48 hours for the dimension's reporting data to appear; registration alone does not demonstrate traffic or conversion results.

Enhanced measurement is disabled in the web stream to avoid automatic form events and duplicate page views. Google signals and user-provided-data collection are not enabled. The tag denies advertising storage, ad user data and ad personalisation, and disables Google signals.

## Checks

Run `node --test docs/check_demo_measurement.cjs` and `python3 docs/check_seo.py`. The behavior tests exercise native referrers, direct and partial/full UTM entries, internal navigation, new external arrivals, late consent, withdrawal, privacy filtering, disabled measurement on local previews and the real analytics/form scripts together through a matched provider return. They make no external requests and do not send a form.

Clock-controlled cases cover a page left open through the exact 30-minute boundary, a preceding event that renews live context and preserves its landing through navigation, an event that cannot revive expired context, unsupported events, unchanged consent on expiry, withdrawal, and blocked storage. The real form script is also checked after expiry so stale attribution fields are omitted while submission remains functional.

After deployment check the banner on mobile, reject/accept/withdraw via the UI, and confirm a visit and demo click in GA4 Realtime. Do not send a real demo request solely to test analytics unless explicitly authorised. Changes to the consent stylesheet require a new asset query version because static assets are cached.

For source validation, inspect the collected parameters and DebugView for organic, referral, direct and UTM test entries, then check processed session source/medium and default channel group. Do not infer the final GA4 channel from local command assertions alone. Also test internal navigation and the permitted form return without sending personal form details to Analytics. The canonical `page_location` policy continues to omit all query parameters, including advertising click IDs; advertising/autotagging validation is outside this change.

Official configuration reference: https://developers.google.com/analytics/devguides/collection/ga4/reference/config

Official channel definitions: https://support.google.com/analytics/answer/9756891?hl=en

CSP origins follow Google's non-advertising guidance: https://developers.google.com/tag-platform/security/guides/csp
