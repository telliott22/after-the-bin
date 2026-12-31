# Route evidence and source audit

**Edition of 31 December 2026** · England, April 2024 to March 2025

The public map covers 321 reporting authorities and 20,947 mapped links. There are 23,875 positive-weight records on these links. The CSV keeps multiple records on a shared line separate. The reported input total is 25,150,954.451 tonnes, including 24,686,038.747 tonnes with a usable first map point. Authorities can report overlapping parts of the system.

## How to inspect a claim

1. Switch on **Route confidence**. Select a filter, then **Explore links**. Search by authority, destination, place or permit. The initial list covers the whole dataset for the chosen streams. Filters change the lines and list. They leave the council’s input total and transparency score in context.
2. Select a link to see its source, distance estimate, quarters, permit, any previous years and the reason for a warning. A selected council's lines and pins are clickable. Select a previous stop to look upstream.
3. **Download records** exports the current list from the public map. The original authority name and step number identify one annual record in this edition. The previous step number links to its parent within the authority. Missing coordinates can leave a gap in the exported chain. The panel retains the full tree. Adding all leg weights will double-count material.

## What counts as evidence

| Public map category | Links | Meaning |
|---|---:|---|
| Route supported | 139 | A second publication describes the relationship for this authority or its regional service. It may come from the same organisation. It cannot certify annual weight or individual loads. |
| Site matched | 7,995 | The destination can be linked to a facility record. There is no separate route confirmation in the evidence used here. |
| Council report | 10,963 | The council supplies a mappable destination. Independent site evidence is insufficient. |
| Possible intermediary | 979 | An endpoint has an office, exporter or broker indicator. This can include the sending end of an onward leg. |
| Check details | 871 | A conflict or caution takes priority. Examples include conflicting postcodes, recovered points, an ambiguous process or a China-labelled endpoint. |

Links take the lowest rating among records sharing a council, source coordinates, destination coordinates and stream. A warning on a reported plant also affects its outgoing connections. Group counts can change when a site point becomes more precise. The categories describe the evidence available here. A missing match does not imply a false claim or illegal movement.

The separate **Transparency** measure tracks the extent of reported treatment outcomes, including declared losses. The confidence filter does not retroactively alter that calculation. A named plant can score well on reporting detail while its position on the map remains disputed.

## Public inputs used in the map

- [Defra WasteDataFlow Q100](https://www.data.gov.uk/dataset/0e0c12d8-24f6-461f-b4bc-f6d6a5bf2de5/waste-data-flow) supplies annual flows, facility details and processor relationships. The build reads 11 releases, 2014/15 to 2024/25. For the ten earlier years it matches the same authority name, collection stream and adjacent permit identities. Legacy numeric permits require a full postcode too. The first decade is uneven, particularly 2014/15. Reorganisations, name changes and missing IDs can break a match. **10,569 links** have a record seen in at least one earlier year. Repetition never raises a confidence rating.
- [GOV.UK Search API](https://www.gov.uk/api/search.json?filter_organisations=environment-agency&q=%22environmental%20permit%20issued%22&count=10) and the [Content API](https://www.gov.uk/api/content/government/publications/b46-1da-environmental-permit-issued) supplied 3,140 search results. The build checked 386 further publication pages whose postcodes appeared in the returns. It uses unambiguous permit IDs in titles or attachment metadata. A different postcode triggers review. These are publication notices, not a complete list of active permits. A notice can be earlier or later than the movement.
- [UK Pollutant Release and Transfer Register](https://www.gov.uk/government/publications/download-industrial-emissions-and-waste-transfer-uk-prtr-data) supplied 5,802 facility rows for 2024. The build checks full postcode with a permit or a unique normalised operator match. It improves 485 site records with nearby official coordinates where the permit and postcode agree. A further 19 records gain a point from a unique permit and matching operator despite an unusable postcode. These fallbacks stay flagged and add 349,749.375 tonnes of mapped first receipts. Facility rows can represent multiple versions of the same site.
- [UK packaging reprocessor and exporter register](https://www.gov.uk/government/publications/public-register-of-reprocessors-and-exporters-of-uk-packaging-waste) distinguishes the business address from the registered processing site. The 18 December 2026 snapshot has 402 rows. Exact normalised business and postcode matches are supplementary evidence only. A 2026 listing cannot establish a 2024/25 receipt.
- [Environment Agency international waste shipments](https://www.data.gov.uk/dataset/5ffdf701-05c2-43b8-ba1e-e65580bbcc08/international-waste-shipments-exported-from-england1) provides national context for reported waste-derived fuel exports. The build combines April–December 2024 and January–March 2025 on the annual running-total sheets. It does not infer a supplier, overseas plant, shipment or destination for an unnamed council load.
- [ONS](https://geoportal.statistics.gov.uk/), [GeoNames](https://www.geonames.org/), [Natural Earth](https://www.naturalearthdata.com/) and [BAG / PDOK](https://www.pdok.nl/) supply geographic context. See [attributions](README.md#source-credits). Straight-line estimates use representative map positions. Many actual routes include intermediate transfers. Distances to country-only points are omitted in the CSV.

The government data above contain public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). File URLs are in [sources.json](tools/sources.json) and [inputs.py](tools/inputs.py). The map stores derived results and outbound references.

## Scope of the publication review

The [report register](REPORTS.md) links 35 further publications to 212 records. It explains which sources identify operators, which restate council accounts, and which only name an eventual destination. The earlier edition had 12 supported links because just a few relationships had explicit second accounts. Permit matching and repeated returns from previous years do not establish movements. Restricted operator returns are excluded from the public build.

As checked on 31 December 2026, the [Defra production specification](https://defra.github.io/waste-tracking-service/production/apiSpecifications/ReceiptAPI.yml) documents submission and amendment of receipts, production approval testing and five reference lists. It provides no movement lookup or public feed. The [data access policy](https://www.gov.uk/government/consultations/implementation-of-mandatory-digital-waste-tracking/outcome/government-response#data-access-data-retention-and-sensitive-information) describes public releases at aggregate level. The map uses no private tracking-service credentials or records.

## Examples and second accounts

- [Cornwall to Coleshill](https://telliott22.github.io/after-the-bin/#council=Cornwall&step=65) has a conflict between the [food digestion permit](https://www.gov.uk/government/publications/b46-1da-environmental-permit-issued) and comments describing aggregate and sludge. A [separate road-sweepings facility](https://dbsprocessing.co.uk/case-study) operates nearby. Both have UK PRTR entries. The return still names the digestion plant, so the map preserves and flags it. The [onward leg](https://telliott22.github.io/after-the-bin/#council=Cornwall&step=67) reports 74.3 tonnes of rejects. The [Aylesbury permit](https://www.gov.uk/government/publications/hp19-8bp-hoban-waste-management-ltd-environmental-permit-issued-eprgb3100cfv002) lists a different postcode.
- [SUEZ on Merseyside](https://www.suez.co.uk/en-gb/news/press-releases/260415-suez-marks-250000-container-milestone-at-kirkby-rail-transfer-loading-station) describes rail transport from Kirkby to Wilton. [West London Waste](https://westlondonwaste.gov.uk/about-us/energy-from-waste-faqs) describes a rail journey from Brentford or Ruislip to Avonmouth. Transfers mentioned only in these accounts are explained in the panel.
- Further accounts cover [Cornwall energy recovery](https://www.suez.co.uk/en-gb/our-offering/success-stories/our-references/a-sustainable-solution-for-household-waste-in-cornwall), [Mitcham](https://westlondonwaste.gov.uk/materials/food), [Beddington](https://slwp.org.uk/your-waste/beddington-erf/), [Tyseley](https://www.birmingham.veolia.co.uk/facilities/energy-recovery), [Leeds](https://www.leeds.gov.uk/bins-and-recycling/your-bins/future-of-leeds-waste), [Lincolnshire](https://www.lincolnshire.gov.uk/news/article/1433/from-waste-to-watts) and [Great Blakenham](https://www.suffolkrecycling.org.uk/what-more-can-i-do/waste-site-visits). The named route checks are curated. They are not a national census of corroborating accounts.

## Additional sources and access limits

The public snapshot and CSV exclude conditionally licensed operator data. Independent internal analysis can compare the following sources under their respective terms.

| Source | Useful test and limitations |
|---|---|
| Environment Agency Waste Data Interrogator [2024](https://www.data.gov.uk/dataset/81f9d676-e77c-4d68-ab0c-b67e0b0b353e/2024-waste-data-interrogator) and [2025](https://www.data.gov.uk/dataset/b90c23d6-3bf7-4e6d-9d7b-304dc2640c27/2025-waste-data-interrogator) | Compare positive receipts and removals, permit, postcode, areas and six-digit waste code in each overlapping calendar year. Both sites can trade with others in the same regions. A compatible pair cannot prove a particular delivery. |
| Materials facility returns [January–September 2024](https://www.data.gov.uk/dataset/59fb9171-15d5-4b34-884c-e63f2a294e38/materials-facilities-waste-returns-data-january-2024-to-september-2024) and [2025](https://www.data.gov.uk/dataset/f4242037-4775-4856-89d7-bedc32e76443/materials-facilities-waste-and-sampling-data-january-to-december-2025) | Some receivers identify supplying councils or upstream permits. Check recycling streams against matching quarters. The comparison covers April–September 2024 and January–March 2025. No equivalent October–December 2024 file was used. Names can be anonymised or inconsistent. |
| [EA Public Registers API](https://www.api.gov.uk/ea/public-registers-for-environmental-information/) | Check permits, current operators, exemptions and brokers. Review [register-specific conditions](https://environment.data.gov.uk/public-register/view/data-licence) before reuse. |
| [SEPA waste sites and capacity](https://www.sepa.org.uk/data/waste-data-reporting/waste-sites-and-capacity-information/), [Natural Resources Wales](https://naturalresources.wales/permits-and-permissions/waste-permitting/submit-your-waste-return/?lang=en) and [My Recycling Wales](https://myrecyclingwales.org.uk/about) | Additional coverage for devolved nations, with different reporting rules. No devolved nation has been added as a reporting authority in this edition. |
| [WRAP local authority portal](https://laportal.wrap.ngo/uk/) and [Defra WIDP facilities list](https://environment.data.gov.uk/dataset/f950789f-4ff2-40a4-8f48-4423e6e4fb4e) | Scheme and capacity context. The WIDP list refers to 2019. Neither validates individual 2024/25 deliveries. |
| [Defra digital waste tracking](https://www.gov.uk/government/publications/digital-waste-tracking-service/digital-waste-tracking-service) | A reporting service. No open historical load-level feed for this reporting year was identified. |

For a disputed route, the most useful further evidence is a dated weighbridge receipt or transfer record identifying the sender and receiving site, waste code and weight. Treatment output allocations can reflect a mixed facility stream. Even those records may not identify which final product contained waste from a particular council.
