const accounts = {
  tyseley: [
    'Veolia',
    'https://www.birmingham.veolia.co.uk/facilities/energy-recovery',
    'Veolia describes treating Birmingham household rubbish at Tyseley.',
  ],
  avonmouth: [
    'West London Waste',
    'https://westlondonwaste.gov.uk/about-us/energy-from-waste-faqs',
    'Black-bin waste goes via Brentford or Ruislip, then by train to Avonmouth near Bristol. The line skips those intermediate stops.',
  ],
  wilton: [
    'SUEZ',
    'https://www.suez.co.uk/en-gb/news/press-releases/260415-suez-marks-250000-container-milestone-at-kirkby-rail-transfer-loading-station',
    'SUEZ describes loading residual waste into containers at Kirkby and moving it by rail to Wilton. The operator supports the route despite the postcode issue.',
  ],
  leeds: [
    'Leeds City Council',
    'https://www.leeds.gov.uk/bins-and-recycling/your-bins/future-of-leeds-waste',
    'Leeds describes sending black-bin waste to the Veolia recycling and energy recovery facility.',
  ],
  lincoln: [
    'Lincolnshire County Council',
    'https://www.lincolnshire.gov.uk/news/article/1433/from-waste-to-watts',
    'The county describes the route to its energy recovery facility.',
  ],
  suffolk: [
    'Suffolk Recycling',
    'https://www.suffolkrecycling.org.uk/what-more-can-i-do/waste-site-visits',
    'Suffolk identifies Great Blakenham as the destination for general rubbish.',
  ],
};
const hrefs = {
  q: 'https://www.data.gov.uk/dataset/0e0c12d8-24f6-461f-b4bc-f6d6a5bf2de5/waste-data-flow',
  ship: 'https://www.data.gov.uk/dataset/5ffdf701-05c2-43b8-ba1e-e65580bbcc08/international-waste-shipments-exported-from-england1',
  west: 'https://westlondonwaste.gov.uk/materials/food',
  cerc: 'https://www.suez.co.uk/en-gb/our-offering/success-stories/our-references/a-sustainable-solution-for-household-waste-in-cornwall',
  beddington: 'https://slwp.org.uk/your-waste/beddington-erf/',
  cornwall: 'https://dbsprocessing.co.uk/case-study',
  mf24: 'https://www.data.gov.uk/dataset/59fb9171-15d5-4b34-884c-e63f2a294e38/materials-facilities-waste-returns-data-january-2024-to-september-2024',
  mf25: 'https://www.data.gov.uk/dataset/f4242037-4775-4856-89d7-bedc32e76443/materials-facilities-waste-and-sampling-data-january-to-december-2025',
  y4: 'https://www.data.gov.uk/dataset/81f9d676-e77c-4d68-ab0c-b67e0b0b353e/2024-waste-data-interrogator',
  y5: 'https://www.data.gov.uk/dataset/b90c23d6-3bf7-4e6d-9d7b-304dc2640c27/2025-waste-data-interrogator',
};
const badge = (rank) =>
  rank < 0 ? '' : '<span class="rank" style="--ink:' + hues[rank] + '">' + levels[rank] + '</span>';
const quarters = (mask) =>
  ['Apr–Jun 24', 'Jul–Sep 24', 'Oct–Dec 24', 'Jan–Mar 25'].filter((_, i) => mask & (1 << i)).join(', ');
function evidencePanel(r, model) {
  const [id, risk, notice, date, prtr, pack] = r.site.proof;
  const { checks, note, history } = r;
  const years = Array.from({ length: 10 }, (_, i) => 2014 + i)
    .filter((year, i) => history & (1 << i))
    .map((y) => y + '/' + String(y + 1).slice(-2));
  const source = (url, label) =>
    '<a target="_blank" rel="noopener" href="' + esc(url) + '">' + esc(label) + ' ↗</a>';
  const comments = {
    office:
      'The address may refer to an office or headquarters. The actual processing site is uncertain.',
    broker:
      'A broker, exporter or unidentified point of export appears on this link. Its address can be administrative.',
    china: 'A China-labelled endpoint needs independent confirmation.',
    fallback:
      'The reported postcode could not be mapped. The point uses a unique permit and operator match in the 2024 UK industrial register.',
    postcode:
      'A GOV.UK notice for this permit lists a different postcode. This may reflect a changed postcode, a site entrance or a reporting error.',
    cornwall:
      'Cornwall names the Coleshill food digestion plant. Its notes describe recovered aggregate and sludge. A separate road-sweepings plant operates nearby. The plant identity needs checking.',
    parent:
      'The previous Coleshill plant is disputed. This leg is reported against it and needs checking.',
  };
  const lines = [];
  if (r.alert)
    lines.push(
      (r.alert !== risk && r.alert === r.parent?.site.proof[1] ? 'Previous stop · ' : '') +
        comments[r.alert],
    );
  if (r.alert === 'parent' && risk === 'postcode') lines.push(comments.postcode);
  if (note === 'cornwall')
    lines.push(
      'Two separate UK PRTR entries are near each other here, EW_EA-17841 for food waste and EW_EA-22581 for road sweepings.',
    );
  if (note === 'cerc')
    lines.push('SUEZ identifies St Dennis as the plant handling residual waste for Cornwall.');
  if (note === 'west')
    lines.push(
      'West London Waste describes food collections going to Mitcham. The borough return names the processor. The regional account does not identify individual loads.',
    );
  if (note === 'beddington')
    lines.push(
      'The South London Waste Partnership describes the Beddington route for residual waste from its member boroughs.',
    );
  if (r.rank === 2)
    lines.push('The council reports this handoff. No independent site match was made for this point.');
  if (r.rank === 3)
    lines.push(
      'The destination matches a site record. That alone cannot show where this load came from.',
    );
  if (r.site.precision === 'country')
    lines.push('The pin represents a country. The receiving town is unresolved.');
  if (r.edge?.records.length > 1)
    lines.push(
      'This line combines ' +
        r.edge.records.length +
        ' returns at matching coordinates. The map uses the most cautious rating.',
    );
  const sources = [source(hrefs.q, 'Defra Q100')];
  for (const paper of r.papers) {
    lines.push(paper.kind + ' · ' + paper.note);
    sources.push(source(paper.url, paper.title));
  }
  if (prtr) {
    lines.push(
      (risk === 'fallback'
        ? ''
        : 'The 2024 UK industrial register matches this postcode and permit or operator. ') +
        'Facility reference ' +
        prtr +
        '.',
    );
    sources.push(
      source(
        'https://www.gov.uk/government/publications/download-industrial-emissions-and-waste-transfer-uk-prtr-data',
        'UK PRTR 2024',
      ),
    );
  }
  if (pack) {
    lines.push(
      pack === 'office'
        ? 'The 2026 packaging register lists this postcode as a business address. Check the physical destination.'
        : 'The 2026 register lists this business at the reprocessing postcode. This later listing cannot establish a 2024/25 delivery.',
    );
    sources.push(
      source(
        'https://www.gov.uk/government/publications/public-register-of-reprocessors-and-exporters-of-uk-packaging-waste',
        'Packaging register',
      ),
    );
  }
  if (notice)
    sources.push(
      source('https://www.gov.uk' + notice, 'Permit notice' + (date ? ' · ' + date.slice(0, 4) : '')),
    );
  if (accounts[note]) {
    const [who, url, text] = accounts[note];
    lines.push(text);
    sources.push(source(url, who));
  } else if (note)
    sources.push(
      source(
        hrefs[note],
        {
          west: 'West London Waste',
          cerc: 'SUEZ',
          cornwall: 'Coleshill plant',
          beddington: 'South London Waste',
        }[note],
      ),
    );
  if (checks) {
    const [supplier, receipt, out, annual] = checks;
    if (supplier)
      lines.push(
        'The receiving materials facility names this council as a supplier in ' +
          quarters(supplier) +
          '.',
      );
    if (receipt) lines.push('The receiver names the upstream permit in ' + quarters(receipt) + '.');
    if (out)
      lines.push(
        'An operator lists the receiving permit as an output destination in ' + quarters(out) + '.',
      );
    if ((supplier | receipt | out) & 3) sources.push(source(hrefs.mf24, 'Materials facilities 2024'));
    if (supplier & 8) sources.push(source(hrefs.mf25, 'Materials facilities 2025'));
    for (const [year, [match, codes]] of Object.entries(annual)) {
      const label = '202' + year;
      lines.push(
        label +
          ' · ' +
          (match === 'area'
            ? 'The receiver reports waste from the area. Supplier identity is unresolved.'
            : match === 'both'
              ? 'Both operators report compatible areas and waste code ' +
                codes.join(' / ') +
                '. Other sites could account for the match.'
              : 'The permit and postcode match a receiving site.'),
      );
      sources.push(source(hrefs['y' + year], 'EA ' + label));
    }
    if (Object.keys(annual).length)
      lines.push(
        'EA returns cover whole calendar years. They cannot isolate the overlapping months or a specific load.',
      );
    if (model.internal && note === 'cornwall')
      lines.push(
        'The road-sweepings plant reports Cornish street-cleaning residues in both years. The named digestion plant lacks that origin match.',
      );
  }
  if (
    r.site.cc &&
    model.fuel[r.site.cc] &&
    (r.s === 5 || /RDF|refuse derived fuel/i.test(r.site.type + ' ' + r.act))
  ) {
    lines.push(
      'National context only · ' +
        t(model.fuel[r.site.cc]) +
        ' of waste-derived fuel went from England to this country in the same year. This does not link the shipment to this council.',
    );
    sources.push(source(hrefs.ship, 'EA fuel exports'));
  }
  return (
    '<section class="evidence">' +
    (r.rank < 0 ? '<b>Reported step</b>' : badge(r.rank)) +
    (r.dist && r.site.precision !== 'country' && r.parent?.site.precision !== 'country'
      ? '<span class="km">~' + r.dist.toLocaleString('en-GB') + ' km direct</span>'
      : '') +
    lines.map((l) => '<p>' + esc(l) + '</p>').join('') +
    (id ? '<p>Reported permit · <b>' + esc(id) + '</b></p>' : '') +
    '<p>' +
    esc(quarters(r.quarters)) +
    '</p>' +
    (history
      ? '<details><summary>Also reported in ' +
        years.length +
        ' earlier ' +
        (years.length === 1 ? 'year' : 'years') +
        '</summary><p>' +
        years.join(' · ') +
        '</p><p>Same authority, stream and permit link. Repeat reporting cannot confirm delivery.</p></details>'
      : '') +
    '<div class="refs">' +
    sources.join(' ') +
    '</div></section>'
  );
}
function installChecks(model, filter, select, branch, legend) {
  const btn = $('confidence'),
    list = $('audit'),
    pick = $('scope');
  if (model.internal) {
    $('privateLabel').hidden = false;
    $('usage').hidden = false;
  }
  $('bands').innerHTML = levels
    .map(
      (text, i) =>
        '<div style="--ink:' + hues[i] + '"><em></em>' + text + '<b id="num' + i + '"></b></div>',
    )
    .reverse()
    .join('');
  function update() {
    const eligible = model.edges.filter((e) => enabled(state.mask, e.s));
    const counts = [0, 0, 0, 0, 0];
    for (const e of eligible) counts[e.rank]++;
    counts.forEach((v, i) => ($('num' + i).textContent = v.toLocaleString('en-GB')));
    const shown = eligible.filter((e) => filterRoute(e, state.routes));
    $('browse').textContent = 'Explore ' + shown.length.toLocaleString('en-GB') + ' links →';
    return shown;
  }
  function mode(on) {
    state.confidence = on;
    if (!on) state.routes = pick.value = 'all';
    press('confidence', on);
    $('checkBody').hidden = !on;
    if (on && !$('keyBody').hidden && innerWidth > 800) legend(false);
    filter(state.mask);
  }
  btn.onclick = () => mode(!state.confidence);
  pick.onchange = () => {
    state.routes = pick.value;
    if (state.branch?.edge && !filterRoute(state.branch.edge, state.routes)) state.branch = null;
    filter(state.mask);
  };
  let collection = [],
    visible = [],
    offset = 0;
  function more() {
    const page = visible.slice(offset, offset + 50);
    $('rows').insertAdjacentHTML(
      'beforeend',
      page
        .map((e, i) => {
          const r = e.records[0],
            source = r.parent?.site.name || e.a.title;
          return (
            '<button data-n="' +
            (offset + i) +
            '"><div><b>' +
            esc(source) +
            ' → ' +
            esc(e.site.name) +
            '</b><p>' +
            esc(e.a.title) +
            ' · ' +
            esc(model.streams[e.s]) +
            ' · ' +
            t(e.kg) +
            '</p></div><div>' +
            badge(e.rank) +
            '<p>' +
            (e.site.precision === 'country' || r.parent?.site.precision === 'country'
              ? 'Country point'
              : '~' + e.dist.toLocaleString('en-GB') + ' km') +
            '</p></div></button>'
          );
        })
        .join(''),
    );
    offset += page.length;
    $('more').hidden = offset >= visible.length;
  }
  function sort() {
    const term = $('look').value.toLowerCase().trim();
    visible = collection.filter((e) =>
      [
        e.a.title,
        e.site.name,
        e.site.place,
        e.site.proof[0],
        ...e.records.map((r) => r.parent?.site.name),
      ]
        .join(' ')
        .toLowerCase()
        .includes(term),
    );
    visible.sort($('order').value === 'distance' ? (a, b) => b.dist - a.dist : (a, b) => b.kg - a.kg);
    $('resultCount').textContent = visible.length.toLocaleString('en-GB') + ' links';
    $('rows').innerHTML = '';
    $('rows').scrollTop = offset = 0;
    more();
  }
  $('browse').onclick = () => {
    collection = update();
    $('look').value = '';
    $('auditTitle').textContent = pick.selectedOptions[0].textContent;
    $('order').value = state.routes === 'far' ? 'distance' : 'weight';
    sort();
    list.showModal();
  };
  $('look').oninput = $('order').onchange = sort;
  $('download').hidden = !!model.internal;
  $('download').onclick = () => {
    if (model.internal) return;
    const url = URL.createObjectURL(
      new Blob(['\uFEFF', auditCsv(visible, model.streams)], { type: 'text/csv;charset=utf-8' }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = 'after-the-bin-2024-25.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  $('more').onclick = more;
  $('rows').onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const edge = visible[Number(b.dataset.n)];
    list.close();
    select(edge.a);
    branch(edge.records.find((r) => r.rank === edge.rank) || edge.records[0]);
  };
  return update;
}

// One CSV row per reported leg. Keeping the record ID allows a return to be
// reconstructed even where several annual legs have a shared map line.
function auditCsv(edges, streams) {
  const csv = [
    [
      'council',
      'step',
      'previous_step',
      'stream',
      'from',
      'from_lon',
      'from_lat',
      'from_precision',
      'to',
      'place',
      'to_lon',
      'to_lat',
      'to_precision',
      'permit',
      'UK_PRTR_ID',
      'tonnes_on_leg',
      'map_km_approx',
      'map_rating',
      'record_rating',
      'flag',
      'reporting_quarters',
      'previous_start_years',
      'permit_notice',
      'source_note',
      'additional_evidence_type',
      'additional_publication',
      'additional_url',
      'additional_evidence',
      'operator_supported_record',
      'operator_or_regional_supported_record',
      'link',
    ],
  ];
  for (const e of edges)
    for (const r of e.records) {
      const [id, risk, path, date, prtr] = r.site.proof;
      const source = r.parent?.site;
      csv.push([
        e.a.name,
        r.id,
        r.parent?.id ?? '',
        streams[e.s],
        source?.name || e.a.title,
        ...(source?.raw || e.a.raw),
        source?.precision || 'authority point',
        r.site.name,
        r.site.place,
        ...r.site.raw,
        r.site.precision,
        id,
        prtr,
        r.kg / 1000,
        r.site.precision === 'country' || source?.precision === 'country' ? '' : e.dist,
        levels[e.rank],
        levels[r.rank],
        Array.from(new Set([r.alert, risk].filter(Boolean))).join(' / '),
        quarters(r.quarters),
        Array.from({ length: 10 }, (_, i) => 2014 + i)
          .filter((y, i) => r.history & (1 << i))
          .join(' '),
        path ? 'https://www.gov.uk' + path : '',
        accounts[r.note]?.[1] || hrefs[r.note] || '',
        ...['kind', 'title', 'url', 'note'].map((field) => r.papers.map((p) => p[field]).join(' | ')),
        r.rank === 4 && r.operator ? 'yes' : 'no',
        r.rank === 4 && r.external ? 'yes' : 'no',
        'https://telliott22.github.io/after-the-bin/#council=' +
          encodeURIComponent(e.a.name) +
          '&step=' +
          r.id,
      ]);
    }
  const cell = (value) => {
    let s = String(value ?? '');
    if (typeof value === 'string' && /^\s*[=+@-]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  return csv.map((row) => row.map(cell).join(',')).join('\r\n');
}
