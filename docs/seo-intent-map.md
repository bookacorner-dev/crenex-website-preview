# Crenex SEO intent map

Updated: 3 December 2026.

This map assigns a commercial purpose to each existing page. The search phrases are semantic targets informed by the published offer and current provider terminology. They are not search-volume estimates, rank measurements or forecasts. Keep the existing canonical URLs and consolidate variants of the same buying intent on the same page.

## Page ownership

| Page | Primary role and search intent | Supporting topics | Boundary |
| --- | --- | --- | --- |
| `/` | Crenex brand; software for selling spaces, capacity and services | Common value proposition and paths to the solutions | Introduce the business; let the solution pages answer sector-specific buying questions. |
| `/industries.html` | Choose an industry solution | Specialty leasing, colocation, GPU capacity, coworking, marinas and configurable operations | A navigation and evaluation hub. Retain the shopping-centre use cases and direct their solution intent to Specialty. |
| `/specialty-leasing.html` | Specialty leasing software; casual mall leasing software | Kiosks, pop-ups, activations, retail media, licences, amendments and charges | Address shopping-centre operators and leasing teams, rather than brands looking to rent a space. |
| `/data-centres.html` | Colocation sales, contracts and billing software | Customer agreements, purchase orders, power commitments, services and effective charging dates | Commercial commitments and finance workflow. Infrastructure operations and consumption-based energy requirements need their own defined scope. |
| `/gpu-infrastructure.html` | Reserved GPU capacity sales and billing software | Capacity agreements, reservation changes, storage, support and renewals | Address providers selling reserved capacity. Do not imply workload orchestration, GPU-hour metering or inference-token billing from the commercial examples. |
| `/coworking.html` | Coworking management, CRM and billing software | Enquiries, memberships, offices, desks, dated changes and recurring charges | Explain the commercial workflow and the role of existing member, access and operational systems. |
| `/marinas.html` | Marina management software for agreements and billing | Berths/slips, vessels, annual/seasonal/visitor stays, services and renewals | Describe the commercial record. Do not imply replacement of fuel, energy, access or maintenance systems. |
| `/other-operations.html` | Evaluate a configurable operation selling spaces, capacity or services | Offer, customer commitment, charge structure and implementation fit | Route known sectors to their specific solutions; validate a new sector before creating another landing page. |
| `/platform.html` | Crenex Platform; sales, contracts and billing platform | Inventory, opportunities, pricing, documents, charges, reporting and Insights | Explain shared capabilities. Keep sector-specific examples and promises with the corresponding solution. |
| `/workflow.html` | Specialty leasing workflow from enquiry to billing | A pop-up booking, approvals, agreement, amendments and finance handoff | A worked retail process supporting Specialty. Preserve its historical URL and focus. |
| `/listing.html` | Space and capacity listing software for operators | Branded catalogue, enquiry capture and Crenex CMS | Explain the operator's catalogue; do not turn this into a public marketplace for renting inventory. |
| `/integrations.html` | Integrations for commercial workflows and billing | Data ownership, mapping, supported interfaces and handoffs by operation | A connection hub. Product names alone do not establish an available connector or a universal data flow. |
| `/mri-integration.html` | MRI PMX integration for short-term leasing | Booking and billing fields, mapping, validation and rollout | The specialised MRI page; retain the official partner reference and configured scope. |
| `/ai-agent.html` | AI automation for sales, contracts and billing | Enquiry follow-up, proposals, approved actions, exceptions and sector examples | Crenex AI is an additional product. Keep its distinction from the platform explicit. |

## Editorial and linking rules

- Preserve the canonical `.html` URLs, existing functional anchors, form parameters and the routing map. Do not create country, annual or keyword variants without a distinct user need and original evidence.
- Keep useful commercial headlines. Put a clear software category and buyer in the introduction, and keep metadata consistent with the visible offer.
- Align the HTML title and description with Open Graph, Twitter and the page's JSON-LD name and description.
- Use one shared software identity: `https://crenex.io/#software`. Pages describing a sector-specific workflow refer to that entity; they are not independent products by default.
- Update sitemap lastmod and page dateModified for substantive changes. A shared entity-description cleanup alone does not require making the content appear newly revised.
- Link within the relevant explanation: sector to shared capability, integration hub to sector data examples, and retail process or article to Specialty. Navigation already makes all five sectors reachable; the goal is useful context, not repeated links everywhere.
- Use visible FAQs to answer purchase decisions. This implementation does not add FAQ rich-result markup, fabricated ratings, price offers or new performance claims.
- Preserve approved metrics and identify worked examples according to their existing status. A competitor's feature is not evidence that Crenex provides it.

## Evidence needed for the next content releases

| Priority | Candidate content | Evidence before publishing | Primary solution |
| --- | --- | --- | --- |
| 1 | A specialty booking that changes after signature | An authorised workflow, dates, roles and the resulting charges; use an explicitly illustrative example unless a customer approves its case. | Specialty Leasing |
| 1 | A colocation service amendment with a PO and effective date | Product-confirmed contract/service flow, charging basis and finance handoff; distinguish kW commitment from kWh consumption. | Data Centres |
| 1 | Reserved GPU capacity agreement and renewal | Product-confirmed reservation terms, billing periods, storage/support and renewal decisions; state separately any usage-metering requirement. | GPU Infrastructure |
| 2 | A coworking membership change during a billing month | Reproducible change date, proration rules, service lines and finance output. | Coworking |
| 2 | An annual or seasonal berth renewal with services | Vessel/berth agreement, dates, service charges and the operator systems involved. | Marinas |
| 2 | An integration field-mapping walkthrough | Agreed records, field owner, direction, validation and exception handling for the named connection. | Integrations / MRI PMX |

Publication depends on the evidence required by each piece, rather than a fixed article quota. Quantitative acquisition goals should be set from comparable processed acquisition data and actual commercial outcomes.

## Technical references

- [Google Search Essentials](https://developers.google.com/search/docs/essentials)
- [Title links](https://developers.google.com/search/docs/appearance/title-link)
- [Crawlable links and anchor text](https://developers.google.com/search/docs/crawling-indexing/links-crawlable)
- [Structured data policies](https://developers.google.com/search/docs/appearance/structured-data/sd-policies)

These references support clarity, crawlability and accurate representation. They do not guarantee rankings, rich results or traffic growth.
