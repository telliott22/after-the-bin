const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const t = (kg, detail = false) =>
  (kg && kg < 1000 && !detail
    ? '<1'
    : (kg / 1000).toLocaleString('en-GB', { maximumFractionDigits: detail ? 3 : 0 })) + ' t';
const pct = (score) => (score == null ? '—' : (score * 100).toFixed(1) + '%');
const press = (id, on) => $(id).setAttribute('aria-pressed', on);
const state = {
  mask: all,
  confidence: false,
  routes: 'all',
  solo: false,
  trace: false,
  level: 'local',
  selected: null,
  branch: null,
  overseas: false,
  paused: matchMedia('(prefers-reduced-motion: reduce)').matches,
};
async function run() {
  const bytes = Uint8Array.from(atob(window.WASTE_DATA), (c) => c.charCodeAt(0));
  delete window.WASTE_DATA;
  const data = await new Response(
    new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')),
  ).json();
  const model = wasteModel(data);
  const small = matchMedia('(max-width:800px)');
  const map = wasteMap(model, state, { select, tip, openPin });
  const panel = $('panel'),
    query = $('query'),
    matches = $('matches'),
    keys = $('keys');
  function tip(a, x, y, edge) {
    const tip = $('tooltip');
    tip.hidden = !a;
    if (!a) return;
    tip.innerHTML = edge
      ? '<b>' +
        esc(edge.site.name) +
        '</b><p>' +
        esc(edge.site.place) +
        ' · ' +
        t(edge.kg) +
        '</p>' +
        badge(edge.rank)
      : '<b>' +
        esc(a.title) +
        '</b><p>' +
        (a.total ? t(a.total) + ' · ' + pct(a.score) + ' traced' : 'No input for these streams') +
        '</p>';
    tip.style.left = Math.max(8, Math.min(innerWidth - tip.offsetWidth - 9, x + 16)) + 'px';
    tip.style.top =
      (y + tip.offsetHeight + 28 > innerHeight ? y - tip.offsetHeight - 12 : y + 17) + 'px';
  }
  function legend(show) {
    $('keyBody').hidden = !show;
    $('legendHead').setAttribute('aria-expanded', show);
    document.querySelector('.right').classList.toggle('compact', !show);
  }
  legend(!small.matches);
  small.onchange = () => legend(!small.matches);
  $('legendHead').onclick = () => legend($('keyBody').hidden);
  keys.innerHTML = model.streams
    .map(
      (title, i) =>
        '<button style="--c:' + palette[i] + '" data-s="' + i + '">' + esc(title) + '</button>',
    )
    .join('');
  keys.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const bit = 1 << Number(b.dataset.s);
    filter(state.solo ? bit : state.mask ^ bit || all);
  };
  $('isolate').onclick = () => {
    state.solo = !state.solo;
    press('isolate', state.solo);
  };
  $('showAll').onclick = () => {
    state.solo = false;
    press('isolate', false);
    filter(all);
  };
  $('trace').onclick = () => {
    state.trace = !state.trace;
    press('trace', state.trace);
    $('ramp').hidden = !state.trace;
    map.refresh();
  };
  const updateChecks = installChecks(model, filter, select, branch, legend);
  function filter(mask) {
    state.mask = mask;
    if (state.branch && !enabled(mask, state.branch.s)) state.branch = null;
    const { kg, count } = model.update(mask);
    Array.from(keys.children).forEach((el, i) => el.setAttribute('aria-pressed', enabled(mask, i)));
    $('summary').innerHTML =
      '<div class="eyebrow">Reported inputs</div><b>' +
      t(kg) +
      '</b><p>' +
      count +
      ' authorities · ' +
      updateChecks().length.toLocaleString('en-GB') +
      ' mapped links</p>';
    render();
    map.refresh();
  }
  function toggleLevel(level) {
    state.level = level;
    press('county', level === 'county');
    press('local', level === 'local');
  }
  for (const level of ['local', 'county'])
    $(level).onclick = () => {
      if (state.level === level) return;
      toggleLevel(level);
      const a = state.selected;
      if (a?.upper || a?.joint) select(level === 'county' ? a.upper : null);
      map.refresh();
    };
  function select(a) {
    dismiss();
    query.value = '';
    query.blur();
    map.clearHover();
    if (small.matches) legend(false);
    if (!state.selected && a) map.remember();
    if (state.selected && !a) map.restore();
    state.selected = a || null;
    state.branch = null;
    state.overseas = false;
    if (a?.joint) toggleLevel('county');
    else if (a?.upper) toggleLevel('local');
    document.body.classList.toggle('pinned', !!a);
    panel.hidden = !a;
    $('summary').hidden = $('hint').hidden = !!a;
    render();
    map.refresh();
    if (a) map.locate(a);
  }
  function openPin(edge) {
    const r = edge.records.find((r) => r.rank === edge.rank) || edge.records[0];
    if (r) branch(r);
  }
  function branch(r) {
    if (r?.edge && !filterRoute(r.edge, state.routes)) {
      $('scope').value = 'all';
      $('scope').onchange();
    }
    state.branch = r;
    render();
    map.refresh(false);
    if (r?.site.point) map.locate(state.selected, r);
    else if (!r) state.overseas ? map.fit('world') : map.locate(state.selected);
  }
  const swatch = (s) => '<i class="swatch" style="--c:' + palette[s] + '"></i>';
  function record(r) {
    const { name, type, place } = r.site;
    const terminal = type === 'Final Destination' && !r.site.point;
    return (
      '<button class="dest" data-row="' +
      r.id +
      '">' +
      swatch(r.s) +
      '<span>' +
      esc(terminal ? r.act || name : name) +
      '<p>' +
      esc([place, terminal ? 'Reported outcome' : r.act || type].filter(Boolean).join(' · ')) +
      '</p>' +
      badge(r.rank) +
      '</span><b>' +
      t(r.kg) +
      '</b></button>'
    );
  }
  const close = '<button class="close" data-do="close" aria-label="Close selection">×</button>';
  const sorted = (rows) =>
    [...rows]
      .sort((a, b) => Number(!!b.site.point) - Number(!!a.site.point) || b.kg - a.kg)
      .map(record)
      .join('');
  function render() {
    const a = state.selected;
    if (location.protocol.startsWith('http')) {
      const url = new URL(location.href);
      url.hash = a
        ? 'council=' +
          encodeURIComponent(a.name) +
          (state.branch ? '&step=' + state.branch.id : state.overseas ? '&overseas=1' : '')
        : '';
      if (url.href !== location.href) history.replaceState(null, '', url);
    }
    if (!a) return;
    const r = state.branch;
    panel.scrollTop = 0;
    if (r) {
      const trail = [];
      for (let node = r.parent; node; node = node.parent)
        trail.unshift(
          '<button class="back" data-row="' + node.id + '">' + esc(node.site.name) + '</button>',
        );
      const { name, type, cc, place, point, precision } = r.site;
      const terminal = type === 'Final Destination' && !r.site.point;
      const gap = r.kg - r.children.reduce((sum, c) => sum + c.kg, 0);
      const gaps =
        r.children.length && Math.abs(gap) > 1
          ? '<p class="note">' +
            (gap > 0
              ? t(gap, true) + ' has no reported onward allocation.'
              : 'Reported outputs exceed the input by ' +
                t(-gap, true) +
                '. The score scales them proportionally.') +
            '</p>'
          : '';
      const facts = [place, precision && precision + ' location', type, r.act].filter(Boolean);
      panel.innerHTML =
        close +
        '<button class="back" data-do="return">← ' +
        esc(a.title) +
        '</button><div class="eyebrow">' +
        swatch(r.s) +
        ' ' +
        esc(model.streams[r.s]) +
        '</div><h2>' +
        esc(terminal ? r.act || name : name) +
        '</h2><b class="heroNum">' +
        t(r.kg, true) +
        '</b><p class="path">' +
        esc(facts.join(' · ')) +
        '</p>' +
        (trail.length ? '<div class="small">Via ' + trail.join(' → ') + '</div>' : '') +
        (r.materials.length ? '<p class="small">' + esc(r.materials.join(' · ')) + '</p>' : '') +
        evidencePanel(r, model) +
        (r.edge?.records.length > 1
          ? '<details><summary>Other records on this line</summary>' +
            sorted(r.edge.records.filter((x) => x !== r)) +
            '</details>'
          : '') +
        (name.includes('Riverside AD')
          ? '<p class="note">Digestion produces biogas and fertiliser. Individual farms are not named in this return. <a href="https://westlondonwaste.gov.uk/materials/food" target="_blank" rel="noopener">West London Waste ↗</a></p>'
          : '') +
        (point
          ? '<button class="action" data-do="locate">Fit route ↗</button>'
          : !terminal
            ? '<p class="note">No usable map location for this step.</p>'
            : '') +
        (r.children.length
          ? '<div class="eyebrow" style="margin-top:14px">Next reported steps</div>' +
            gaps +
            sorted(r.children)
          : '<p class="note">' +
            (r.bands[4]
              ? 'The return ends here without a confirmed treatment.'
              : r.bands[3]
                ? 'The endpoint lacks sufficient site information.'
                : 'This is the last reported step. No later destination is recorded.') +
            '</p>');
      return;
    }
    const exports = a.exports.filter((r) => enabled(state.mask, r.s));
    const rows = state.overseas ? exports : a.roots.filter((r) => enabled(state.mask, r.s));
    const bars = a.split
      .map((kg, s) => ({ kg, s }))
      .filter((v) => v.kg)
      .sort((a, b) => b.kg - a.kg)
      .map(
        ({ kg, s }) =>
          '<button data-stream="' +
          s +
          '" style="--c:' +
          palette[s] +
          ';--pct:' +
          (kg / Math.max(...a.split)) * 100 +
          '%;opacity:' +
          (enabled(state.mask, s) ? 1 : 0.5) +
          '" title="Isolate or reset stream">' +
          swatch(s) +
          '<span>' +
          esc(model.streams[s]) +
          '</span><b>' +
          t(kg) +
          '</b><em></em></button>',
      )
      .join('');
    panel.innerHTML =
      close +
      '<div class="eyebrow">' +
      (a.joint ? 'County / joint return' : 'Local authority') +
      '</div><h2>' +
      esc(a.title) +
      '</h2>' +
      (a.upper
        ? '<button class="action" data-do="upper">Also see ' + esc(a.upper.title) + ' →</button>'
        : '') +
      '<div class="numbers"><div><b>' +
      t(a.total) +
      '</b><p>' +
      (state.mask === all ? 'Reported inputs' : 'Selected inputs') +
      '</p></div><div><b class="score">' +
      pct(a.score) +
      '</b><p>Traced to site</p></div></div><div class="bars">' +
      bars +
      '</div>' +
      (state.routes !== 'all'
        ? '<p class="note">' +
          a.edges.filter((e) => enabled(state.mask, e.s) && filterRoute(e, state.routes)).length +
          ' links on map. Totals and steps keep the full stream context. <button class="action" data-do="resetRoutes">Reset routes</button></p>'
        : '') +
      '<div class="tabs"><button data-do="first" aria-pressed="' +
      !state.overseas +
      '">First stops</button><button data-do="abroad" aria-pressed="' +
      state.overseas +
      '">Overseas · ' +
      exports.length +
      '</button></div>' +
      (state.overseas && rows.length
        ? '<p class="small">First overseas handoff per branch. Regional entries have no map point.</p>'
        : '') +
      (rows.length
        ? sorted(rows)
        : '<p class="empty">' +
          (a.total
            ? 'No overseas destinations reported for this selection.'
            : 'No input for these streams.') +
          '</p>') +
      '<div class="panelFoot"><button class="action" data-do="all">All streams</button><button class="action" data-do="method">How we trace</button></div>';
  }
  panel.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.row !== undefined) return branch(state.selected.rows[+d.row]);
    if (d.stream !== undefined) {
      const mask = 1 << d.stream;
      return filter(state.mask === mask ? all : mask);
    }
    switch (d.do) {
      case 'close':
        select(null);
        break;
      case 'return':
        branch(null);
        break;
      case 'resetRoutes':
        $('scope').value = 'all';
        $('scope').onchange();
        break;
      case 'locate':
        map.locate(state.selected, state.branch);
        break;
      case 'upper':
        select(state.selected.upper);
        break;
      case 'all':
        filter(all);
        break;
      case 'method':
        $('about').showModal();
        break;
      case 'first':
      case 'abroad':
        state.overseas = d.do === 'abroad';
        branch(null);
        break;
    }
  };
  let cursor = -1;
  function dismiss() {
    matches.hidden = true;
    query.setAttribute('aria-expanded', false);
    query.removeAttribute('aria-activedescendant');
    cursor = -1;
  }
  function search() {
    const term = query.value.trim().toLowerCase();
    if (small.matches) legend(false);
    const list = model.authorities
      .filter((a) => (a.name + ' ' + a.title).toLowerCase().includes(term))
      .sort(
        (a, b) =>
          Number(b.name.toLowerCase().startsWith(term)) - Number(a.name.toLowerCase().startsWith(term)),
      );
    matches.innerHTML =
      list
        .map(
          (a) =>
            '<button type="button" tabindex="-1" role="option" aria-selected="false" id="opt' +
            a.id +
            '" data-id="' +
            a.id +
            '">' +
            esc(a.title) +
            '</button>',
        )
        .join('') || '<p>No matching English authority</p>';
    cursor = -1;
    matches.scrollTop = 0;
    matches.hidden = false;
    query.setAttribute('aria-expanded', true);
  }
  matches.onclick = (e) => {
    const b = e.target.closest('button');
    if (b) select(model.authorities[b.dataset.id]);
  };
  query.onfocus = query.oninput = search;
  query.onblur = () => {
    setTimeout(() => {
      if (!matches.contains(document.activeElement)) dismiss();
    }, 140);
  };
  query.onkeydown = (e) => {
    const list = matches.querySelectorAll('button');
    if (!list.length) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      list[Math.max(0, cursor)].click();
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      list[cursor]?.setAttribute('aria-selected', false);
      cursor = (cursor + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length;
      const b = list[cursor];
      b.setAttribute('aria-selected', true);
      b.scrollIntoView({ block: 'nearest' });
      query.setAttribute('aria-activedescendant', b.id);
    }
  };
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.finder')) dismiss();
    if (small.matches && !e.target.closest('.right')) legend(false);
  });
  document.addEventListener('keydown', (e) => {
    if ($('about').open || $('audit').open) return;
    if (e.key === 'Escape') {
      if (!matches.hidden) {
        dismiss();
        query.blur();
      } else if (state.branch) branch(null);
      else select(null);
    }
    if (e.key === '/' && e.target !== query) {
      e.preventDefault();
      query.focus();
    }
  });
  $('info').onclick = () => $('about').showModal();
  $('about')
    .querySelectorAll('a')
    .forEach((el) => {
      el.target = '_blank';
      el.rel = 'noopener';
    });
  function pause() {
    const b = $('pause');
    b.title = state.paused ? 'Play animation' : 'Pause animation';
    b.setAttribute('aria-label', b.title);
    b.innerHTML =
      '<svg viewBox="0 0 24 24"><path d="' +
      (state.paused ? 'M5 3l15 9L5 21Z' : 'M5 3h5v18H5zM14 3h5v18h-5z') +
      '"/></svg>';
  }
  $('pause').onclick = () => {
    state.paused = !state.paused;
    pause();
    map.refresh(false);
  };
  $('in').onclick = () => map.zoom(1.7);
  $('out').onclick = () => map.zoom(1 / 1.7);
  for (const name of ['home', 'world']) $(name).onclick = () => map.fit(name);
  const deep = new URLSearchParams(location.hash.slice(1));
  const initial = model.authorities.find((a) => a.name === deep.get('council'));
  pause();
  filter(all);
  if (initial) {
    select(initial);
    if (deep.has('step') && initial.rows[deep.get('step')]?.site) branch(initial.rows[deep.get('step')]);
    else if (deep.has('overseas')) {
      state.overseas = true;
      branch(null);
    }
  }
  $('loading').hidden = true;
}
run().catch((err) => {
  console.error(err);
  $('loading').textContent =
    'Could not open the map. Reload in a current version of Chrome, Firefox or Safari.';
});
