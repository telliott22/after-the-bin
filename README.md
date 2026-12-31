# After the Bin

[Explore the map](https://telliott22.github.io/after-the-bin/) · [Follow Harrow](https://telliott22.github.io/after-the-bin/#council=Harrow%20LB)

An interactive map of waste reported by 321 English authorities in April 2024 to March 2025. It draws 20,947 positive-weight links between mapped locations, including onward handoffs abroad. The lights travel from sender to receiver. Line width represents reported tonnage in bands. Animation speed is illustrative.

## Route confidence

[Source audit and methodology](SOURCES.md) · [Inspect the Cornwall example](https://telliott22.github.io/after-the-bin/#council=Cornwall&step=65)

Turn on **Route confidence** to compare council reports with facility records and second accounts. Choose **Explore links** to inspect anomalies, domestic distances or overseas routes. Download the filtered records as CSV. A supported route can still have an uncertain annual weight. No category certifies a particular load.

The [council and operator report register](REPORTS.md) documents the review of 35 additional publications. Of 139 supported links, 25 have operator accounts and another 75 have regional service evidence. The remaining 39 rely on further accounts from the reporting body or its scheme. No receipt-level verification is implied.

## Using the map

- Hover over an area to dim other routes. Click or tap to inspect an authority. Choose a first stop to see the next steps, or choose **Overseas** to jump to the first foreign receiver on each path.
- Use **Districts** for local returns and **County & joint** for the separate disposal authority where applicable. Areas with one return keep that return. Collections shared across districts appear under one authority.
- Use the top-right key to toggle streams. Turn on **Solo** and choose a stream to isolate it. **Transparency** shades each area by the traced share of the selected inputs.
- Drag, pinch or scroll to navigate. Use **UK** and **World** to reframe. Press **/** to search and **Escape** to back out. With the map focused, use the arrows and + or −. The pause control freezes motion. The initial setting respects reduced motion.
- On a web server the URL follows the selected authority and step. Step numbers are specific to this edition.

## Run or deploy

Open [docs/index.html](docs/index.html) in a current browser, or run the following command and visit <http://localhost:8000>.

```sh
python3 -m http.server 8000 --directory docs
```

Publish the contents of `docs/` to any static web host. On GitHub Pages select **main** and **/docs** in Settings → Pages. There are no API keys, runtime servers, tile requests, tracking scripts or external JavaScript dependencies. The browser decodes the bundled gzip snapshot with DecompressionStream.

## Reading the numbers

The source is [Defra WasteDataFlow question 100](https://www.data.gov.uk/dataset/0e0c12d8-24f6-461f-b4bc-f6d6a5bf2de5/waste-data-flow). Coverage is **England as the reporting area**. Wales, Scotland, Northern Ireland and other countries can be receivers. The map shows reported handoffs during the year. It cannot verify delivery, route geometry, actual travel dates or individual loads.

- Material rows can repeat the processor total. The builder counts the total once per processor input or output ID and follows the sender IDs to reconstruct the tree. Each descendant retains its original collection stream, including when a sorting plant creates rejects.
- The headline sums first receipts only, 25,150,954.451 tonnes. Different authorities can report overlapping parts of the system, so treat this as a total of returns. Onward tonnages do not add to that headline. Geographic points cover 24,686,038.747 tonnes of first receipts. Reported items without a usable map location remain accessible in the panel.
- Links group identical authority, starting coordinates, ending coordinates and collection stream. A link needs two usable locations. Co-located handoffs are drawn as points. The animation samples links for performance. Map lines are annual aggregates. Points can represent more than one facility or record. Use the panel for the complete list.
- The score divides reconciled weight at qualifying domestic or overseas final sites and identified plant losses by input weight. Each branch has a weight budget. Excess outputs are scaled proportionally with largest-remainder rounding to kilograms. Shortfalls remain unknown. The panel preserves the raw reported weights.
- The [site and outcome rules](tools/coverage_rules.py) check for a recognised end operation and enough identifying detail, such as a UK postcode plus a name or permit. Overseas sites need address evidence and a locality match. Transfers, generic exporters, insufficient detail, unknown treatment and China-labelled endpoints are excluded. This is a measure of traceability in the returns. It cannot establish recycling quality, the final buyer of a product or where fertiliser is spread.
- Authority points are representative. UK locations use postcode points or district means. Overseas locations use reported addresses, town matches or country reference points with an explicit precision label. Town matching is approximate and a reported address can be an office. Regional entries such as EU unspecified have no invented coordinates. The map does not incorporate restricted site-wide waste reports.

## Rebuild and test

The published snapshot is ready to use. To regenerate it, use a Python environment with the packages in requirements.txt and enough space for the national datasets.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
python tools/build.py
node tests/data.cjs
```

The [base source URLs](tools/inputs.py) and [evidence inputs](tools/sources.json) are cached in `.cache/` or the directory specified by BIN_CACHE. The first run downloads all eleven annual Q100 files, national registers and matching GOV.UK publication metadata. Allow time for rate-limited requests. The builder checks mass balance before writing `docs/flows.js`. Gazetteers change over time, so update the pinned test expectations only after reviewing changes in coverage and attribution. To exercise browser interactions locally or against a deployment, run the following commands with Node.js and Playwright.

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node tests/check.cjs
node tests/check.cjs https://telliott22.github.io/after-the-bin/
```

## Source credits

- Defra WasteDataFlow and [ONS local authority districts, December 2024](https://geoportal.statistics.gov.uk/). Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). Contains OS data © Crown copyright and database right 2024. Contains National Statistics data © Crown copyright and database right 2024.
- Postcode locations and towns derived from [GeoNames](https://www.geonames.org/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Contains Royal Mail data © Royal Mail copyright and database right 2026](https://download.geonames.org/export/zip/readme.txt). Locations have been matched, filtered and in some cases averaged.
- [PDOK / BAG](https://www.pdok.nl/) for two Dutch address points. [Natural Earth](https://www.naturalearthdata.com/) for world geometry and reference points. Geometry is simplified for display.
- [West London Waste](https://westlondonwaste.gov.uk/materials/food) for context on anaerobic digestion.
