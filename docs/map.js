function wasteMap(model, state, events) {
  const frame = $('map'),
    ground = $('ground').getContext('2d'),
    traffic = $('traffic').getContext('2d'),
    labels = $('labels').getContext('2d'),
    routes = document.createElement('canvas').getContext('2d');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let restoreView,
    w,
    h,
    dpr,
    view,
    hover,
    focus,
    particles = [],
    pins = [],
    stamp = 0,
    clock = 0,
    request,
    flight,
    dirty = true,
    mode = 'home';
  const screen = ([x, y]) => [(x - view.x) * view.k + w / 2, (y - view.y) * view.k + h / 2];
  const inside = ([x, y], pad = 0) => x >= -pad && x <= w + pad && y >= -pad && y <= h + pad;
  function shape(rings) {
    const path = new Path2D();
    let l = Infinity,
      r = -Infinity,
      t = Infinity,
      b = -Infinity;
    for (const ring of rings) {
      ring.forEach((point, i) => {
        const [x, y] = project(point);
        if (!i) path.moveTo(x, y);
        else path.lineTo(x, y);
        l = Math.min(l, x);
        r = Math.max(r, x);
        t = Math.min(t, y);
        b = Math.max(b, y);
      });
      path.closePath();
    }
    return { path, l, r, t, b };
  }
  const countries = Object.entries(model.world).map(([code, [, rings]]) => ({ code, ...shape(rings) }));
  const areas = model.areas.map((a) => ({ ...a, ...shape(a.rings) }));
  const hit = document.createElement('canvas').getContext('2d');
  function pick(x, y) {
    x = (x - w / 2) / view.k + view.x;
    y = (y - h / 2) / view.k + view.y;
    return areas.find(
      (a) => x >= a.l && x <= a.r && y >= a.t && y <= a.b && hit.isPointInPath(a.path, x, y, 'evenodd'),
    )?.[state.level];
  }
  const shades = [
    [160, 71, 84],
    [219, 134, 88],
    [232, 196, 119],
    [107, 186, 168],
    [25, 152, 166],
  ];
  function colour(x) {
    if (x === null) return '#354655';
    const i = Math.min(3, Math.floor(x * 4)),
      f = x * 4 - i;
    return (
      'rgb(' + shades[i].map((n, j) => Math.round(n * (1 - f) + f * shades[i + 1][j])).join(',') + ')'
    );
  }
  function clear(c) {
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.globalAlpha = 1;
    c.clearRect(0, 0, w, h);
  }
  function geo(c) {
    c.translate(w / 2, h / 2);
    c.scale(view.k, view.k);
    c.translate(-view.x, -view.y);
  }
  function backdrop() {
    const c = ground;
    clear(c);
    const ocean = c.createRadialGradient(
      w * 0.51,
      h * 0.47,
      0,
      w * 0.5,
      h * 0.5,
      Math.hypot(w, h) * 0.61,
    );
    ocean.addColorStop(0, '#102737');
    ocean.addColorStop(1, '#040f19');
    c.fillStyle = ocean;
    c.fillRect(0, 0, w, h);
    c.save();
    geo(c);
    const k = view.k;
    const step = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 45].find((v) => v * k > 75) || 60;
    c.beginPath();
    for (let i = -180; i <= 180; i += step) {
      c.moveTo(i, -180);
      c.lineTo(i, 180);
    }
    for (let j = -80; j <= 80; j += step) {
      const y = project([0, j])[1];
      c.moveTo(-180, y);
      c.lineTo(180, y);
    }
    c.strokeStyle = '#7ed6fa0c';
    c.lineWidth = 0.8 / k;
    c.stroke();
    const visible = (a) =>
      Math.abs((a.l + a.r) / 2 - view.x) < (a.r - a.l + w / k) / 2 &&
      Math.abs((a.t + a.b) / 2 - view.y) < (a.b - a.t + h / k) / 2;
    c.lineJoin = 'round';
    for (const a of countries) {
      if (!visible(a)) continue;
      c.fillStyle = a.code === 'GB' ? '#213a48' : '#182e3c';
      c.strokeStyle = '#456174';
      c.lineWidth = 0.75 / k;
      c.fill(a.path, 'evenodd');
      c.stroke(a.path);
    }
    for (const a of areas) {
      if (!visible(a)) continue;
      c.fillStyle = state.trace ? colour(a[state.level].score) : '#223d4c';
      c.strokeStyle = state.trace ? '#12263799' : '#486372';
      c.lineWidth = 0.65 / k;
      c.fill(a.path, 'evenodd');
      c.stroke(a.path);
    }
    c.restore();
  }
  const dash = [[4, 4], [1, 5], [6, 4], [], []];
  const buckets = Array.from({ length: 6 * 6 * 5 }, () => []);
  let activeLines = [],
    visibleEdges = [];
  function bake() {
    clear(routes);
    visibleEdges = [];
    const k = view.k;
    for (const arr of buckets) arr.length = 0;
    for (const e of model.edges) {
      if (!enabled(state.mask, e.s) || !filterRoute(e, state.routes)) continue;
      const [x, y] = screen(e.from),
        [u, v] = screen(e.to),
        [i, j] = screen(e.control);
      if (
        Math.max(x, u, i) < 0 ||
        Math.max(y, v, j) < 0 ||
        Math.min(x, u, i) > w ||
        Math.min(y, v, j) > h
      )
        continue;
      const length = e.length * k;
      const grade = Math.min(5, Math.max(0, Math.floor(Math.log10(e.kg / 2000) * 1.23)));
      const p = { e, x, y, u, v, i, j, length, grade };
      buckets[(state.confidence ? e.rank * 36 : 0) + grade * 6 + e.s].push(p);
      visibleEdges.push(p);
    }
    routes.lineCap = 'round';
    buckets.forEach((lines, index) => {
      if (!lines.length) return;
      const grade = Math.floor((index % 36) / 6);
      const rank = Math.floor(index / 36);
      routes.setLineDash(state.confidence ? dash[rank] : []);
      routes.strokeStyle = state.confidence ? hues[rank] : palette[index % 6];
      routes.lineWidth =
        [0.48, 0.53, 0.62, 0.75, 1, 1.5][grade] * Math.max(0.8, Math.min(1.6, (k / 50) ** 0.18));
      routes.globalAlpha = [0.088, 0.14, 0.205, 0.28, 0.435, 0.71][grade];
      routes.beginPath();
      for (const p of lines) arc(routes, p);
      routes.stroke();
    });
    dirty = false;
  }
  function arc(c, { x, y, u, v, i, j, length }) {
    c.moveTo(x, y);
    if (length < 0.1) c.arc(x, y, 1, 0, 7);
    else c.quadraticCurveTo(i, j, u, v);
  }
  function dot(c, x, y, r, colour) {
    c.fillStyle = colour;
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.fill();
  }
  function paint() {
    if (dirty) {
      backdrop();
      bake();
    }
    const c = labels;
    clear(c);
    const a = state.selected || hover;
    focus = a;
    if (a) {
      c.save();
      geo(c);
      for (const area of areas)
        if (area[state.level] === a) {
          c.fillStyle = '#82d9e33b';
          c.strokeStyle = '#d9f9ff';
          c.lineWidth = 1.6 / view.k;
          c.fill(area.path, 'evenodd');
          c.stroke(area.path);
        }
      c.restore();
    }
    c.globalAlpha = a ? 0.07 : state.trace ? 0.17 : state.mask === all ? 0.79 : 1;
    c.drawImage(routes.canvas, 0, 0, w, h);
    c.globalAlpha = 1;
    let shown = a ? visibleEdges.filter((p) => p.e.a === a) : visibleEdges;
    if (state.branch) {
      const trail = new Set();
      function walk(r) {
        if (r.edge) trail.add(r.edge);
        r.children.forEach(walk);
      }
      walk(state.branch);
      for (let r = state.branch.parent; r; r = r.parent) if (r.edge) trail.add(r.edge);
      shown = shown.filter((p) => trail.has(p.e));
    }
    if (state.overseas && !state.branch) shown = shown.filter((p) => p.e.abroad);
    activeLines = shown;
    pins = [];
    if (a) {
      c.lineCap = 'round';
      for (const p of shown) {
        const col = state.confidence ? hues[p.e.rank] : palette[p.e.s];
        c.setLineDash(state.confidence ? dash[p.e.rank] : []);
        c.beginPath();
        arc(c, p);
        c.strokeStyle = col;
        c.lineWidth = 1.2 + 0.34 * p.grade;
        c.globalAlpha = 0.87;
        c.stroke();
        if (inside([p.u, p.v])) {
          c.globalAlpha = 1;
          dot(c, p.u, p.v, 3.8, '#091825');
          dot(c, p.u, p.v, 2.55, col);
          pins.push(p);
        }
      }
      c.setLineDash([]);
      c.globalAlpha = 1;
    }
    particles = shown
      .filter((p) => p.length > 6 && (a || p.e.seed < (p.grade + 2) * 0.034))
      .sort((p, q) => q.grade - p.grade)
      .slice(0, 1050);
    annotate(c, a);
    if (a) {
      const [x, y] = screen(a.point);
      dot(c, x, y, 10, '#cfffff40');
      dot(c, x, y, 6, '#fff');
      dot(c, x, y, 3, '#0c2431');
    }
    drawParticles();
  }
  const places = [
    ['London', -0.12, 51.505],
    ['Manchester', -2.24, 53.48],
    ['Birmingham', -1.9, 52.48],
    ['Newcastle', -1.61, 54.97],
    ['Bristol', -2.59, 51.45],
    ['Edinburgh', -3.19, 55.95],
    ['Leeds', -1.55, 53.8],
    ['Dublin', -6.26, 53.35],
    ['Belfast', -5.93, 54.6],
    ['Glasgow', -4.25, 55.86],
    ['Norwich', 1.29, 52.63],
    ['Plymouth', -4.14, 50.38],
    ['Liverpool', -2.99, 53.41],
    ['Cardiff', -3.18, 51.48],
    ['Hull', -0.34, 53.74],
    ['Brighton', -0.14, 50.83],
    ['Nottingham', -1.15, 52.95],
    ['Southampton', -1.4, 50.91],
    ['Carlisle', -2.93, 54.89],
    ['Cambridge', 0.12, 52.2],
    ['Oxford', -1.26, 51.75],
    ['Sheffield', -1.47, 53.38],
    ['York', -1.08, 53.96],
    ['Exeter', -3.53, 50.72],
    ['Aberdeen', -2.1, 57.15],
    ['Amsterdam', 4.9, 52.37],
    ['Paris', 2.35, 48.85],
    ['Brussels', 4.35, 50.85],
    ['Rotterdam', 4.48, 51.92],
    ['Lille', 3.06, 50.63],
    ['Calais', 1.86, 50.95],
  ];
  const regions = [
    ['WALES', -3.9, 52.34],
    ['IRELAND', -8, 53.1],
    ['SCOTLAND', -4.6, 56.58],
    ['NORTH SEA', 1.65, 54.64],
    ['IRISH SEA', -5.02, 53.87],
    ['FRANCE', 2, 49.58],
    ['ENGLISH CHANNEL', -1.1, 50.04],
  ];
  function annotate(c, a) {
    const boxes = [];
    function label(name, pt, kind) {
      const [x, y] = screen(pt);
      if (!inside([x, y])) return;
      const region = kind === 'region',
        city = kind === 'city',
        pin = kind === 'pin';
      c.font =
        (region ? '550 10' : pin ? '650 13' : city ? '530 11.5' : '560 12') +
        'px -apple-system,BlinkMacSystemFont,Arial,sans-serif';
      c.letterSpacing = region ? '2.5px' : '0px';
      const len = c.measureText(name).width,
        top = y - 8;
      let left = region ? x - len / 2 : x + 7;
      const limit = w > 800 && y < 405 && !$('keyBody').hidden ? w - 257 : w - 10;
      if (left + len > limit) left = x - len - 8;
      if (
        !pin &&
        (left + len > limit || left < 4 || (a && w > 800 && left < 340) || (w <= 800 && y < 108))
      )
        return;
      if (boxes.some(([l, t, r, b]) => left < r && left + len > l && top < b && top + 16 > t)) return;
      boxes.push([left - 18, top - 10, left + len + 18, top + 26]);
      c.textBaseline = 'middle';
      c.lineJoin = 'round';
      c.lineWidth = 3.5;
      c.strokeStyle = '#071626d9';
      c.strokeText(name, left, y);
      c.fillStyle = region ? '#87a8bc' : pin ? '#fff' : city ? '#d2dee6' : '#b4d2df';
      c.fillText(name, left, y);
      if (!region) {
        dot(c, x, y, 3, '#06131e');
        dot(c, x, y, 1.65, pin ? '#fff' : '#c6daea');
      }
    }
    if (state.branch?.site.point)
      label(
        (['town', 'country'].includes(state.branch.site.precision)
          ? state.branch.site.name
          : state.branch.site.place) || state.branch.site.name.slice(0, 30),
        state.branch.site.point,
        'pin',
      );
    if (a)
      label(a.title.replace(/ (County|District|City|Borough) Council| \(London\)/g, ''), a.point, 'pin');
    if (view.k < 29) {
      label('England', project([-1.9, 53.3]), 'world');
      const seen = new Set();
      for (const p of [...visibleEdges].sort((a, b) => b.e.kg - a.e.kg)) {
        const site = p.e.site;
        if (!site.cc || seen.has(site.cc) || (a && a !== p.e.a) || !inside([p.u, p.v])) continue;
        seen.add(site.cc);
        label(model.world[site.cc]?.[0] || site.place, site.point, 'world');
      }
    } else {
      for (const [name, x, y] of places) label(name, project([x, y]), 'city');
      for (const [name, x, y] of regions) label(name, project([x, y]), 'region');
      if (view.k > 135)
        for (const area of areas) {
          if (view.k < 300 && area.local.id % 3) continue;
          const b = area.local;
          label(
            b.title.replace(/ (Metropolitan |City |District |Borough )?Council| \(London\)/g, ''),
            b.point,
            'city',
          );
        }
    }
    c.letterSpacing = '0px';
  }
  function drawParticles() {
    const c = traffic;
    clear(c);
    if (state.paused) return;
    c.lineCap = 'round';
    for (const p of particles) {
      const { x, y, u, v, i, j, e, length } = p;
      const duration = Math.max(1500, Math.min(12500, length * 24 + 1100));
      const count = Math.max(1, Math.min(14, Math.ceil(length / 200)));
      for (let n = 0; n < count; n++) {
        const t = (clock / duration + e.seed + n / count) % 1,
          f = 1 - t;
        const px = x * f * f + 2 * i * f * t + u * t * t,
          py = y * f * f + 2 * j * f * t + v * t * t;
        if (!inside([px, py], 10)) continue;
        const tail = Math.min(12 / length, t);
        c.globalAlpha = focus ? 0.98 : state.trace ? 0.23 : 0.85;
        c.strokeStyle = state.confidence ? hues[e.rank] : palette[e.s];
        c.lineWidth = focus ? 2.45 : 1.55;
        c.beginPath();
        c.moveTo(px, py);
        c.lineTo(
          px - 2 * tail * ((i - x) * f + (u - i) * t),
          py - 2 * tail * ((j - y) * f + (v - j) * t),
        );
        c.stroke();
        dot(c, px, py, focus ? 2.05 : 1.22, '#efffff');
      }
    }
  }
  function tick(time) {
    request = null;
    if (time - stamp >= 1000 / 40 || flight) {
      if (!state.paused) clock += Math.min(70, time - stamp);
      stamp = time;
      if (flight) {
        const { start, from, to } = flight,
          t = Math.min(1, Math.max(0, (time - start) / 550)),
          f = t * t * (3 - 2 * t);
        view = {
          x: from.x + (to.x - from.x) * f,
          y: from.y + (to.y - from.y) * f,
          k: from.k * (to.k / from.k) ** f,
        };
        if (t === 1) flight = null;
        dirty = true;
      }
      if (dirty) paint();
      else if (!state.paused) drawParticles();
    }
    if (!state.paused || flight || dirty) start();
  }
  function start() {
    if (!request) request = requestAnimationFrame(tick);
  }
  function change(target, next = '', animate = true) {
    mode = next;
    for (const name of ['world', 'home']) $(name).setAttribute('aria-pressed', mode === name);
    flight = null;
    if (animate && view && !motion.matches && !state.paused)
      flight = { start: performance.now(), from: view, to: target };
    else {
      view = target;
      dirty = true;
    }
    start();
  }
  function centre(point, k) {
    const small = w <= 800;
    const offsetX = state.selected && !small ? Math.min(65, w * 0.065) : 0;
    const offsetY = state.selected && small ? -h * 0.19 : 0;
    return { x: point[0] - offsetX / k, y: point[1] - offsetY / k, k };
  }
  function fit(name, animate = true) {
    const small = w <= 800;
    const height = state.selected && small ? h * 0.47 : h;
    const width = state.selected && !small ? w - 330 : w;
    if (name === 'world') {
      const bounds = [-6, 2, -72, -58];
      for (const e of state.selected?.edges || model.edges) {
        if (!enabled(state.mask, e.s) || !filterRoute(e, state.routes) || !e.abroad) continue;
        for (const [x, y] of [e.from, e.to, e.control]) {
          bounds[0] = Math.min(bounds[0], x);
          bounds[1] = Math.max(bounds[1], x);
          bounds[2] = Math.min(bounds[2], y);
          bounds[3] = Math.max(bounds[3], y);
        }
      }
      const [l, r, t, b] = bounds,
        margin = small ? 24 : Math.min(w * 0.23, 270);
      const availW = small ? w - 2 * margin : w - margin - (state.selected ? 355 : 78);
      const k = Math.min(22, availW / (r - l), (height * 0.74) / (b - t));
      const dx = small ? 0 : ((state.selected ? 355 : 78) - margin) / 2;
      change(
        { x: (l + r) / 2 - dx / k, y: (t + b) / 2 + (small && state.selected ? h * 0.19 : 0) / k, k },
        'world',
        animate,
      );
    } else
      change(centre(project([-2.14, 53.36]), Math.min(height / 15.1, width / 9.3)), 'home', animate);
  }
  function locate(a, row) {
    const pt = row?.site.point || a.point;
    const dist = row ? Math.hypot(pt[0] - a.point[0], pt[1] - a.point[1]) : 0;
    const size = Math.min(w <= 800 ? w * 0.84 : Math.max(170, w - 630), w <= 800 ? h * 0.31 : h * 0.73);
    if (row) {
      const k = Math.max(0.55, Math.min(620, size / (dist + 0.48)));
      change(centre([(a.point[0] + pt[0]) / 2, (a.point[1] + pt[1]) / 2], k));
    } else change(centre(pt, Math.max(48, Math.min(310, size / (a.joint ? 4 : 2.6)))));
  }
  function zoom(mult, x = w / 2, y = h / 2, animate = true) {
    const k = Math.max(Math.min(w / 375, h / 270), Math.min(4500, view.k * mult));
    change(
      {
        k,
        x: view.x + (x - w / 2) * (1 / view.k - 1 / k),
        y: view.y + (y - h / 2) * (1 / view.k - 1 / k),
      },
      '',
      animate,
    );
  }
  function resize() {
    w = frame.clientWidth;
    h = frame.clientHeight;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    for (const c of [ground, traffic, labels, routes]) {
      c.canvas.width = Math.round(w * dpr);
      c.canvas.height = Math.round(h * dpr);
    }
    if (!view || mode) fit(mode || 'home', false);
    else {
      dirty = true;
      start();
    }
  }
  function clearHover() {
    if (hover) {
      hover = null;
      paint();
    }
    frame.style.cursor = '';
    $('tooltip').hidden = true;
  }
  // Quadratic segments are tested only within the selected authority.
  function routeAt(x, y) {
    if (!state.selected) return;
    const near = pins.find((p) => Math.hypot(x - p.u, y - p.v) < 8);
    if (near) return near;
    hit.lineWidth = 11;
    return activeLines.find((p) => {
      if (
        x < Math.min(p.x, p.i, p.u) - 6 ||
        x > Math.max(p.x, p.i, p.u) + 6 ||
        y < Math.min(p.y, p.j, p.v) - 6 ||
        y > Math.max(p.y, p.j, p.v) + 6
      )
        return false;
      hit.beginPath();
      arc(hit, p);
      return hit.isPointInStroke(x, y);
    });
  }
  function move(x, y) {
    let a = pick(x, y);
    const p = routeAt(x, y);
    if (!state.selected && a !== hover) {
      hover = a;
      paint();
    }
    frame.style.cursor = p || a ? 'pointer' : 'grab';
    events.tip(p ? p.e.a : a, x, y, p?.e);
  }
  const pointers = new Map();
  let drag;
  frame.onpointerdown = (e) => {
    frame.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    clearHover();
    drag = { x: e.clientX, y: e.clientY, v: view, moved: pointers.size > 1 };
    if (pointers.size === 2) drag.dist = distance();
  };
  function distance() {
    const [a, b] = pointers.values();
    return Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1]));
  }
  frame.onpointermove = (e) => {
    const x = e.clientX,
      y = e.clientY;
    if (!pointers.has(e.pointerId)) {
      if (e.pointerType !== 'touch' && !flight) move(x, y);
      return;
    }
    pointers.set(e.pointerId, [x, y]);
    if (pointers.size === 2) {
      const dist = distance(),
        [a, b] = pointers.values();
      zoom(dist / drag.dist, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, false);
      drag.dist = dist;
      return;
    }
    const dx = x - drag.x,
      dy = y - drag.y;
    if (Math.hypot(dx, dy) > 4) drag.moved = true;
    if (drag.moved)
      change({ x: drag.v.x - dx / view.k, y: drag.v.y - dy / view.k, k: view.k }, '', false);
  };
  frame.onpointercancel = frame.onpointerup = (e) => {
    if (!pointers.delete(e.pointerId)) return;
    if (!drag.moved && e.type === 'pointerup') {
      const x = e.clientX,
        y = e.clientY;
      const p = routeAt(x, y);
      if (p) events.openPin(p.e);
      else events.select(pick(x, y));
    }
    if (pointers.size) {
      const [[x, y]] = pointers.values();
      drag = { x, y, v: view, moved: true };
    }
  };
  frame.onpointerleave = clearHover;
  frame.onwheel = (e) => {
    e.preventDefault();
    clearHover();
    zoom(
      Math.exp(-Math.max(-180, Math.min(180, e.deltaY * (e.deltaMode ? 20 : 1))) * 0.0028),
      e.clientX,
      e.clientY,
      false,
    );
  };
  frame.onkeydown = (e) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (d) {
      e.preventDefault();
      change({ x: view.x + (d[0] * 110) / view.k, y: view.y + (d[1] * 110) / view.k, k: view.k });
    }
    if (['+', '=', '-'].includes(e.key)) zoom(e.key === '-' ? 0.6 : 1.6);
  };
  addEventListener('resize', resize);
  resize();
  return {
    fit,
    zoom,
    locate,
    clearHover,
    remember() {
      restoreView = { view, mode };
    },
    restore() {
      if (restoreView?.mode) fit(restoreView.mode);
      else if (restoreView) change(restoreView.view);
      restoreView = null;
    },
    refresh(full = true) {
      if (full) dirty = true;
      paint();
      start();
    },
  };
}
