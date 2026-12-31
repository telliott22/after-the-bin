const palette = ['#39e1da', '#669fff', '#ffbd51', '#97e866', '#c18bff', '#ff737a'];
const all = 63,
  enabled = (mask, s) => Boolean(mask & (1 << s));
const shortName = (n) => n.replace(/ LB$/, ' (London)').replace(/ WDA \(MBC\)/, ' Waste Authority');
function countyOf(code) {
  const n = Number(code.slice(3));
  if (code.startsWith('E07')) {
    const ranges = [
      [8, 12, 'Cambridgeshire'],
      [32, 39, 'Derbyshire'],
      [40, 47, 'Devon'],
      [61, 65, 'East Sussex'],
      [66, 77, 'Essex'],
      [78, 83, 'Gloucestershire'],
      [84, 94, 'Hampshire'],
      [95, 104, 'Hertfordshire'],
      [105, 116, 'Kent'],
      [117, 128, 'Lancashire'],
      [129, 135, 'Leicestershire'],
      [136, 142, 'Lincolnshire'],
      [143, 149, 'Norfolk'],
      [170, 176, 'Nottinghamshire'],
      [177, 181, 'Oxfordshire'],
      [192, 199, 'Staffordshire'],
      [200, 206, 'Suffolk'],
      [207, 217, 'Surrey'],
      [218, 222, 'Warwickshire'],
      [223, 229, 'West Sussex'],
      [234, 239, 'Worcestershire'],
      [240, 243, 'Hertfordshire'],
      [244, 245, 'Suffolk'],
    ];
    const county = ranges.find(([lo, hi]) => lo <= n && n <= hi);
    if (county) return county[2] + ' County Council';
  }
  if (code.startsWith('E08')) {
    if (n <= 9) return 'Greater Manchester WDA (MBC)';
    if (n >= 11 && n <= 15) return 'Merseyside WDA (MBC)';
  }
  if (code.startsWith('E09')) {
    if ([5, 9, 15, 17, 18, 27].includes(n)) return 'West London Waste Authority';
    if ([3, 7, 10, 12, 14, 19, 31].includes(n)) return 'North London Waste Authority';
    if ([2, 16, 25, 26].includes(n)) return 'East London Waste Authority';
    if ([13, 20, 22, 32].includes(n)) return 'Western Riverside Waste Authority';
  }
}
const project = ([x, y]) => [
  x,
  (-Math.asinh(Math.tan((Math.max(-83, Math.min(83, y)) * Math.PI) / 180)) * 180) / Math.PI,
];
const levels = [
  'Check details',
  'Possible intermediary',
  'Council report',
  'Site matched',
  'Route supported',
];
const hues = ['#ff8885', '#ffbd6a', '#ebd58c', '#79b6ff', '#65e8c1'];
const filterRoute = (e, view) =>
  view === 'all' ||
  (view === 'supported' && e.rank === 4) ||
  (view === 'operator' && e.rank === 4 && e.records.every((r) => r.operator)) ||
  (view === 'external' && e.rank === 4 && e.records.every((r) => r.external)) ||
  (view === 'destinations' &&
    e.records.some((r) => r.papers.some((p) => p.kind === 'Destination only'))) ||
  (view === 'sites' && e.rank >= 3) ||
  (view === 'review' && e.rank < 2) ||
  (view === 'far' && e.dist >= 200 && !e.abroad) ||
  (view === 'exports' && e.abroad);
function kilometres(a, b) {
  const phi = (y) => Math.atan(Math.sinh((-y * Math.PI) / 180));
  const l = phi(a[1]),
    r = phi(b[1]);
  return Math.round(
    12742 *
      Math.asin(
        Math.min(
          1,
          Math.sqrt(
            Math.sin((l - r) / 2) ** 2 +
              Math.cos(l) * Math.cos(r) * Math.sin(((a[0] - b[0]) * Math.PI) / 360) ** 2,
          ),
        ),
      ),
  );
}
function wasteModel(data) {
  const sites = data.sites.map(([name, type, cc, place, x, y, precision], index) => ({
    proof: data.evidence[index],
    name,
    type,
    cc,
    place,
    point: x != null ? project([x, y]) : null,
    raw: x != null ? [x, y] : null,
    precision,
  }));
  const edges = [];
  const authorities = data.authorities.map(([name, point, records], id) => {
    const a = {
      name,
      id,
      title: shortName(name),
      raw: point,
      point: project(point),
      rows: [],
      roots: [],
      exports: [],
      edges: [],
    };
    const grouped = new Map();
    for (const [prev, k, kg, s, act, bands, materials, quarters, history, note, checks] of records) {
      const parent = a.rows[prev],
        site = sites[k],
        r = {
          id: a.rows.length,
          site,
          parent,
          kg,
          s,
          act,
          bands,
          materials,
          quarters,
          history,
          note,
          checks,
          papers: (data.citations?.[name + '|' + a.rows.length] || []).map(
            (key) => data.publications[key],
          ),
          children: [],
        };
      const [, risk, notice, , prtr] = site.proof;
      const problems = [risk, parent?.site.proof[1]];
      r.alert =
        note === 'cornwall'
          ? 'cornwall'
          : parent?.note === 'cornwall'
            ? 'parent'
            : problems.find((k) => ['china', 'postcode', 'fallback'].includes(k)) ||
              problems.find(Boolean);
      r.operator =
        ['tyseley', 'cerc', 'wilton'].includes(note) || r.papers.some((p) => p.kind === 'Operator');
      r.external =
        r.operator ||
        ['west', 'beddington'].includes(note) ||
        r.papers.some((p) => p.kind === 'Regional service');
      r.rank = r.alert
        ? ['office', 'broker'].includes(r.alert)
          ? 1
          : 0
        : note || r.external || r.papers.some((p) => p.kind === 'Council') || checks?.[0] || checks?.[1]
          ? 4
          : notice || prtr || (checks && Object.keys(checks[3]).length)
            ? 3
            : 2;
      r.dist = 0;
      if (!site.point) r.rank = -1;
      a.rows.push(r);
      if (parent) parent.children.push(r);
      else a.roots.push(r);
      if (site.cc && !parent?.foreign) a.exports.push(r);
      r.foreign = parent?.foreign || !!site.cc;
      const from = parent ? parent.site.point : a.point,
        to = site.point;
      if (!from || !to || !kg) continue;
      const key = [from, to, s].join(',');
      if (!grouped.has(key)) {
        const dx = to[0] - from[0],
          dy = to[1] - from[1],
          length = Math.hypot(dx, dy);
        const bend = Math.min(0.27, 0.12 + 0.045 * s, 28 / (length || 1));
        const control = [from[0] + dx / 2 + dy * bend, from[1] + dy / 2 - dx * bend];
        const edge = {
          from,
          to,
          control,
          length,
          s,
          kg: 0,
          rank: 4,
          records: [],
          dist: kilometres(from, to),
          a,
          seed: (edges.length * 0.61803398875) % 1,
          abroad: site.cc || parent?.site.cc,
          site,
        };
        edges.push(edge);
        a.edges.push(edge);
        grouped.set(key, edge);
      }
      r.edge = grouped.get(key);
      r.edge.kg += kg;
      r.dist = r.edge.dist;
      r.edge.records.push(r);
      r.edge.rank = Math.min(r.edge.rank, r.rank);
    }
    return a;
  });
  const lookup = new Map(authorities.map((a) => [a.name, a]));
  const areas = Object.entries(data.areas).map(([code, [name, rings]]) => {
    const local = lookup.get(name),
      county = lookup.get(countyOf(code)) || local;
    if (local !== county) {
      local.upper = county;
      county.joint = true;
    }
    return { local, county, rings };
  });
  function update(mask) {
    let kg = 0,
      count = 0;
    for (const a of authorities) {
      a.total = 0;
      a.traced = 0;
      a.split = data.streams.map(() => 0);
      for (const r of a.roots) {
        a.split[r.s] += r.kg;
        if (enabled(mask, r.s)) {
          a.total += r.kg;
          a.traced += r.bands[0] + r.bands[1] + r.bands[2];
        }
      }
      a.score = a.total ? a.traced / a.total : null;
      kg += a.total;
      if (a.total) count++;
    }
    return { kg, count };
  }
  return {
    authorities,
    edges,
    areas,
    world: data.world,
    streams: data.streams,
    update,
    internal: data.internal,
    fuel: data.fuel,
  };
}
