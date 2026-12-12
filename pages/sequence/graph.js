// graph.js - Course map on the Course sequence page: the program, its core courses, majors, minors and option lists,
// the courses in each, and prerequisite arrows (from a course to the course it leads to).
// Drawn as SVG in a fold-out section (<details id="graphBox">); drawn only once the section is opened.
// Layout, left to right: program -> groups (Core, majors, minors, lists) -> courses; prerequisite arrows curve
// on the right of the course column. Click (or Enter on) any box to highlight what it is linked to.
(function () {
  const box = document.querySelector('#graphBox');
  if (!box) return;
  const OPEN_KEY = 'course-planner.graph-open';
  const SIDE_KEY = 'course-planner.graph-side';       // '0' when the details panel is folded away
  const LAYOUT_KEY = 'course-planner.graph-layout';   // 'circle' (default), 'net' or 'list'
  const NS = 'http://www.w3.org/2000/svg';
  const courses = data.courses.filter((c) => !c.uni);
  const byHn = {};
  courses.forEach((c) => { if (c.hn) byHn[c.hn] = c; });

  // ---------- the links ----------
  // prerequisites: course codes named in the prerequisite text that are courses of this program
  const prereqOf = {}, nextOf = {};
  courses.forEach((c) => { prereqOf[c.id] = []; nextOf[c.id] = []; });
  courses.forEach((c) => {
    const text = (c.prereq && c.prereq.text) || '';
    const codes = [...new Set(text.match(/[A-Z]{4}\d{4}/g) || [])];
    codes.forEach((code) => {
      const p = courseById[code] && !courseById[code].uni ? courseById[code] : byHn[code];
      if (p && p.id !== c.id && !prereqOf[c.id].includes(p.id)) { prereqOf[c.id].push(p.id); nextOf[p.id].push(c.id); }
    });
  });
  const LIST_LABEL = { it: 'IT options', general: 'General electives', tech: 'Technical electives', progopt: 'Program options' };
  // groups ("hubs"): core, each major and minor, each option list
  const hubs = [];
  const core = courses.filter((c) => c.required);
  if (core.length) hubs.push({ key: 'h:core', kind: 'core', label: tr((data.labels && data.labels.core) || 'Core'), members: core.map((c) => c.id) });
  data.groups.forEach((g) => hubs.push({ key: 'h:' + g.id, kind: g.type.toLowerCase(), label: `${tr(g.type)}: ${g.name}`, rule: g.rule,
    members: g.members.filter((id) => courseById[id] && !courseById[id].uni) }));
  const lists = [...new Set(courses.flatMap((c) => c.lists || []))].filter((l) => l !== 'uni');
  lists.forEach((l) => hubs.push({ key: 'h:list:' + l, kind: 'list', label: tr(LIST_LABEL[l] || 'Other electives'),
    members: courses.filter((c) => (c.lists || []).includes(l)).map((c) => c.id) }));
  const placed = new Set(hubs.flatMap((h) => h.members));
  const rest = courses.filter((c) => !placed.has(c.id));
  if (rest.length) hubs.push({ key: 'h:other', kind: 'list', label: tr('Other electives'), members: rest.map((c) => c.id) });
  const hubsOf = {};
  hubs.forEach((h) => h.members.forEach((id) => { (hubsOf[id] = hubsOf[id] || []).push(h); }));
  // recommended semester, to order the courses inside each group
  const semOf = {};
  (data.sequence || []).forEach((s) => s.courses.forEach((id) => { semOf[id] = s.sem; }));
  const order = (a, b) => (semOf[a] || 99) - (semOf[b] || 99) || a.localeCompare(b);

  // ---------- drawing ----------
  const W = { prog: 130, hub: 200, course: 300 };
  const X = { prog: 8, hub: 176, course: 420 };
  const ROW = 30, NODE_H = 24, HUB_H = 36, TOP = 14;
  const svgEl = (tag, attrs = {}, parent) => {
    const el = document.createElementNS(NS, tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    if (parent) parent.appendChild(el);
    return el;
  };
  const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
  let selected = null;

  // which groups and courses to show for the chosen view
  function view(show) {
    if (show === 'prereq') {
      const ids = courses.filter((c) => prereqOf[c.id].length || nextOf[c.id].length).map((c) => c.id);
      return { hubs: hubs.map((h) => ({ ...h, members: h.members.filter((id) => ids.includes(id)) })).filter((h) => h.members.length), extra: [] };
    }
    if (show === 'choice') {
      const coreHub = hubs.find((h) => h.key === 'h:core');
      const mine = chosen().map((id) => hubs.find((h) => h.key === 'h:' + id)).filter(Boolean);
      if (mine.length) return withLinked([coreHub, ...mine].filter(Boolean));
    }
    if (show && show !== 'all') {
      const h = hubs.find((x) => x.key === show);
      if (h) return withLinked([h]);
    }
    return { hubs };
  }
  // these groups, plus the courses outside them that are a prerequisite of, or need, one of their courses
  function withLinked(list) {
    const inside = new Set(list.flatMap((h) => h.members));
    const linked = [...new Set([...inside].flatMap((id) => [...prereqOf[id], ...nextOf[id]]))].filter((id) => !inside.has(id));
    const out = [...list];
    if (linked.length) out.push({ key: 'h:linked', kind: 'linked', label: tr('Linked by prerequisites'), members: linked });
    return { hubs: out };
  }
  // the major or minors chosen above the map (saved by sequence.js)
  const chosen = () => { const s = loadState(); return s.major ? [s.major] : (s.minors || []); };
  function showOptions() {
    const sel = document.querySelector('#graphShow');
    const mine = chosen().map((id) => hubs.find((h) => h.key === 'h:' + id)).filter(Boolean);
    sel.innerHTML = (mine.length ? `<option value="choice">${esc(tr('My choice: core + {list}', { list: mine.map((h) => h.label).join(', ') }))}</option>` : '')
      + `<option value="all">${tr('Whole program')}</option><option value="prereq">${tr('Prerequisite links only')}</option>`
      + hubs.map((h) => `<option value="${esc(h.key)}">${esc(h.label)}</option>`).join('');
    sel.value = mine.length ? 'choice' : 'all';
    const note = document.querySelector('#graphNote');
    if (note) note.textContent = mine.length
      ? tr('Showing the core courses and {list}, with the courses linked to them by prerequisites. Change the choice above, or use Show.', { list: mine.map((h) => h.label).join(', ') })
      : tr('Choose a major or minors above to see only the courses you need; until then the whole program is shown.');
  }

  function draw() {
    const show = document.querySelector('#graphShow').value;
    const v = view(show);
    const svg = document.querySelector('#graph');
    svg.innerHTML = '';
    const defs = svgEl('defs', {}, svg);
    const marker = svgEl('marker', { id: 'arrow', viewBox: '0 0 10 10', refX: '9', refY: '5', markerWidth: '7', markerHeight: '7', orient: 'auto-start-reverse' }, defs);
    svgEl('path', { d: 'M0 0L10 5L0 10z', fill: 'currentColor' }, marker);
    const layout = document.querySelector('#graphLayout').value;
    const circle = layout === 'circle', isNet = layout === 'net';
    svg.classList.toggle('circle', circle);
    svg.classList.toggle('net', isNet);
    svg.closest('.graph-wrap').classList.toggle('is-circle', circle);
    svg.closest('.graph-wrap').classList.toggle('is-net', isNet);
    box.classList.toggle('is-net', isNet);
    if (!circle) svg.style.maxWidth = '';
    if (isNet) {
      drawNet(svg, v);
      if (selected && !svg.querySelector(`[data-key="${CSS.escape(selected)}"]`)) selected = null;
      highlight();
      return;
    }
    if (circle) {
      drawCircle(svg, v, defs);
      if (selected && !svg.querySelector(`[data-key="${CSS.escape(selected)}"]`)) selected = null;
      highlight();
      return;
    }

    // rows: each course once, under the first shown group it belongs to
    const rowOf = {}, rows = [], hubPos = [];
    let y = TOP;
    v.hubs.forEach((h) => {
      const own = h.members.filter((id) => !(id in rowOf)).sort(order);
      const startY = y;
      own.forEach((id) => { rowOf[id] = y; rows.push(id); y += ROW; });
      const ys = (own.length ? own : h.members).map((id) => rowOf[id]).filter((n) => n !== undefined);
      let cy = ys.length ? (Math.min(...ys) + Math.max(...ys)) / 2 + NODE_H / 2 : startY + NODE_H / 2;
      const prev = hubPos[hubPos.length - 1];
      if (prev && cy < prev.cy + HUB_H + 8) cy = prev.cy + HUB_H + 8;
      hubPos.push({ h, cy });
      if (cy + HUB_H / 2 > y) y = cy + HUB_H / 2;
      y += 12;   // a little space between groups
    });
    const height = Math.max(y, TOP + HUB_H) + 10;
    const arcRoom = rows.some((id) => prereqOf[id].some((p) => p in rowOf)) ? 150 : 20;
    const width = X.course + W.course + arcRoom;
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('width', width);
    svg.setAttribute('height', height);
    const progY = Math.max(TOP + 22, hubPos.length ? hubPos[0].cy : 0);   // level with the first group, so it is in view when the map opens

    const edges = svgEl('g', { class: 'edges' }, svg);
    const nodes = svgEl('g', { class: 'nodes' }, svg);
    const edge = (a, b, d, cls) => svgEl('path', { d, class: 'edge ' + cls, 'data-a': a, 'data-b': b }, edges);
    const curve = (x1, y1, x2, y2) => { const m = (x1 + x2) / 2; return `M${x1} ${y1}C${m} ${y1} ${m} ${y2} ${x2} ${y2}`; };

    // program -> groups -> courses
    hubPos.forEach(({ h, cy }) => {
      edge('p', h.key, curve(X.prog + W.prog, progY, X.hub, cy), 'e-prog');
      h.members.forEach((id) => { if (id in rowOf) edge(h.key, 'c:' + id, curve(X.hub + W.hub, cy, X.course, rowOf[id] + NODE_H / 2), 'e-member k-' + h.kind); });
    });
    // prerequisite arrows on the right
    const xr = X.course + W.course;
    rows.forEach((id) => prereqOf[id].forEach((p) => {
      if (!(p in rowOf)) return;
      const y1 = rowOf[p] + NODE_H / 2, y2 = rowOf[id] + NODE_H / 2, d = 24 + Math.min(110, Math.abs(y2 - y1) * 0.3);
      edge('c:' + p, 'c:' + id, `M${xr} ${y1}C${xr + d} ${y1} ${xr + d} ${y2} ${xr + 4} ${y2}`, 'e-prereq').setAttribute('marker-end', 'url(#arrow)');
    }));

    const done = new Set(loadState().done);
    const node = (key, x, yTop, w, h, cls, label, title) => {
      const g = svgEl('g', { class: 'node ' + cls, 'data-key': key, tabindex: '0', role: 'button', 'aria-label': title }, nodes);
      svgEl('title', {}, g).textContent = title;
      svgEl('rect', { x, y: yTop, width: w, height: h, rx: 6 }, g);
      return g;
    };
    // program
    const pg = node('p', X.prog, progY - 22, W.prog, 44, 'n-prog', data.code, `${data.code} ${tr(data.program)}`);
    svgEl('text', { x: X.prog + W.prog / 2, y: progY - 3, 'text-anchor': 'middle', class: 'strong' }, pg).textContent = data.code;
    svgEl('text', { x: X.prog + W.prog / 2, y: progY + 13, 'text-anchor': 'middle', class: 'small' }, pg).textContent = tr('{n} courses', { n: courses.length });
    // groups
    hubPos.forEach(({ h, cy }) => {
      const n = h.members.filter((id) => done.has(id)).length;
      const g = node(h.key, X.hub, cy - HUB_H / 2, W.hub, HUB_H, 'n-hub k-' + h.kind, h.label, `${h.label} (${n}/${h.members.length})`);
      svgEl('text', { x: X.hub + 10, y: cy - 2, class: 'strong' }, g).textContent = cut(h.label, 27);
      svgEl('text', { x: X.hub + 10, y: cy + 12, class: 'small' }, g).textContent = tr('{d} of {n} completed', { d: n, n: h.members.length });
    });
    // courses
    rows.forEach((id) => {
      const c = courseById[id], yTop = rowOf[id], isDone = done.has(id);
      const first = (hubsOf[id] || [])[0];
      const g = node('c:' + id, X.course, yTop, W.course, NODE_H, `n-course k-${first ? first.kind : 'list'}${isDone ? ' done' : ''}`, id,
        `${id} ${c.name}${isDone ? ' (' + tr('Completed') + ')' : ''}`);
      svgEl('rect', { x: X.course, y: yTop, width: 5, height: NODE_H, class: 'stripe' }, g);
      const t = svgEl('text', { x: X.course + 12, y: yTop + 16 }, g);
      svgEl('tspan', { class: 'strong' }, t).textContent = id + ' ';
      t.appendChild(document.createTextNode(cut(c.name, 31)));
      if (isDone) svgEl('text', { x: X.course + W.course - 18, y: yTop + 17, class: 'tick' }, g).textContent = '✓';
    });
    if (selected && !svg.querySelector(`[data-key="${CSS.escape(selected)}"]`)) selected = null;
    highlight();
  }

  // ---------- circle layout ("body of knowledge") ----------
  // Program in the middle; a ring of groups (each an arc over its own courses); the courses on the outer ring.
  // Inside the circle: a line from a group to each of its courses that sits in another group's arc (a course shared by
  // two areas), and red prerequisite arrows from course to course.
  function drawCircle(svg, v, defs) {
    const done = new Set(loadState().done);
    const seen = new Set(), sectors = [];
    v.hubs.forEach((h) => {
      const own = h.members.filter((id) => !seen.has(id)).sort(order);
      own.forEach((id) => seen.add(id));
      sectors.push({ h, own });
    });
    const SLOT = 18, GAP = 2;                       // px per course on the outer ring; empty slots between groups
    const slots = Math.max(1, seen.size + GAP * sectors.filter((s) => s.own.length).length);
    const R = Math.max(170, (slots * SLOT) / (2 * Math.PI));
    const LABEL = 84, size = Math.round(2 * (R + LABEL) + 16), c = size / 2;
    const rOut = R - 14, rIn = R - 36, step = (2 * Math.PI) / slots;
    svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
    svg.removeAttribute('width');
    svg.removeAttribute('height');
    svg.style.maxWidth = Math.round(size * 1.3) + 'px';   // a small map (few courses) is not blown up to the full width
    const pt = (a, r) => [c + r * Math.sin(a), c - r * Math.cos(a)];
    const P = (a, r) => pt(a, r).map((n) => n.toFixed(1)).join(' ');
    const angOf = {};
    let k = 0;
    sectors.forEach((s) => {
      if (!s.own.length) return;
      k += GAP / 2;
      s.a0 = k * step;
      s.own.forEach((id) => { angOf[id] = (k + 0.5) * step; k++; });
      s.a1 = k * step;
      s.mid = (s.a0 + s.a1) / 2;
      k += GAP / 2;
    });
    // a group with no course of its own (all of them sit in earlier groups): a dot inside the ring, near its courses
    sectors.forEach((s) => {
      if (s.own.length) return;
      const as = s.h.members.filter((id) => id in angOf).map((id) => angOf[id]);
      const x = as.reduce((t, a) => t + Math.sin(a), 0), y = as.reduce((t, a) => t + Math.cos(a), 0);
      s.mid = Math.atan2(x, y);
      if (s.mid < 0) s.mid += 2 * Math.PI;
      s.dot = true;
    });
    const edges = svgEl('g', { class: 'edges' }, svg);
    const bands = svgEl('g', { class: 'nodes' }, svg);
    const arrows = svgEl('g', { class: 'edges' }, svg);
    const nodes = svgEl('g', { class: 'nodes' }, svg);
    const edge = (g, a, b, d, cls) => svgEl('path', { d, class: 'edge ' + cls, 'data-a': a, 'data-b': b }, g);
    const bend = (a1, r1, a2, r2, pull) => {   // a curve between two points, pulled toward the middle of the circle
      const [x1, y1] = pt(a1, r1), [x2, y2] = pt(a2, r2);
      const qx = c + ((x1 + x2) / 2 - c) * pull, qy = c + ((y1 + y2) / 2 - c) * pull;
      return `M${x1.toFixed(1)} ${y1.toFixed(1)}Q${qx.toFixed(1)} ${qy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
    };
    const node = (g, key, cls, title) => {
      // no <title> here: the circle shows its own label at once on hover or focus (see the tooltip below)
      return svgEl('g', { class: 'node ' + cls, 'data-key': key, tabindex: '0', role: 'button', 'aria-label': title, 'data-tip': title }, g);
    };
    const PROG_R = 48, DOT_R = rIn - 46;
    sectors.forEach((s, i) => {
      const h = s.h, from = s.dot ? DOT_R : rIn;
      edge(edges, 'p', h.key, `M${P(s.mid, PROG_R)}L${P(s.mid, from - (s.dot ? 9 : 0))}`, 'e-prog');
      h.members.forEach((id) => {
        if (!(id in angOf)) return;
        if (s.own.includes(id)) edge(edges, h.key, 'c:' + id, `M${P(angOf[id], rOut)}L${P(angOf[id], R - 6)}`, 'e-member e-tick k-' + h.kind);
        else edge(edges, h.key, 'c:' + id, bend(s.mid, from, angOf[id], rIn, s.dot ? 0.6 : 0.25), 'e-member e-shared k-' + h.kind);
      });
      const n = h.members.filter((id) => done.has(id)).length;
      const g = node(bands, h.key, 'n-hub k-' + h.kind, `${h.label} (${n}/${h.members.length})`);
      if (s.dot) {
        const [x, y] = pt(s.mid, DOT_R);
        svgEl('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: 9, class: 'band' }, g);
        const inward = pt(s.mid, DOT_R - 16);   // its name just inside the dot
        svgEl('text', { x: inward[0].toFixed(1), y: inward[1].toFixed(1), dy: '0.35em', 'text-anchor': 'middle', class: 'dot-label' }, g)
          .textContent = cut(h.label.replace(/^[^:]+:\s*/, ''), 18);
        return;
      }
      const pad = Math.min(step * 0.35, (s.a1 - s.a0) / 4), a0 = s.a0 + pad, a1 = s.a1 - pad, big = a1 - a0 > Math.PI ? 1 : 0;
      svgEl('path', { class: 'band', d: `M${P(a0, rOut)}A${rOut} ${rOut} 0 ${big} 1 ${P(a1, rOut)}L${P(a1, rIn)}A${rIn} ${rIn} 0 ${big} 0 ${P(a0, rIn)}Z` }, g);
      // the group name along its arc, read left to right (the lower half runs the other way)
      const lower = s.mid > Math.PI / 2 && s.mid < (3 * Math.PI) / 2;
      const rt = (rIn + rOut) / 2;
      const id = 'arc' + i;
      svgEl('path', { id, d: lower ? `M${P(a1, rt)}A${rt} ${rt} 0 ${big} 0 ${P(a0, rt)}` : `M${P(a0, rt)}A${rt} ${rt} 0 ${big} 1 ${P(a1, rt)}`, fill: 'none' }, defs);
      const chars = Math.floor(((a1 - a0) * rt) / 6.4);
      if (chars >= 4) {
        const t = svgEl('text', { class: 'band-label', dy: '0.35em' }, g);
        const tp = svgEl('textPath', { href: '#' + id, startOffset: '50%', 'text-anchor': 'middle' }, t);
        tp.textContent = cut(chars > 22 ? h.label : h.label.replace(/^[^:]+:\s*/, ''), chars);
      }
    });
    // prerequisite arrows, on top of the ring
    Object.keys(angOf).forEach((id) => prereqOf[id].forEach((p) => {
      if (!(p in angOf)) return;
      edge(arrows, 'c:' + p, 'c:' + id, bend(angOf[p], R - 8, angOf[id], R - 9, 0.1), 'e-prereq').setAttribute('marker-end', 'url(#arrow)');
    }));
    // courses on the outer ring: a dot, and the code outside it
    sectors.forEach((s) => s.own.forEach((id) => {
      const a = angOf[id], isDone = done.has(id), cc = courseById[id];
      const g = node(nodes, 'c:' + id, `n-course k-${s.h.kind}${isDone ? ' done' : ''}`, `${id} ${cc.name}${isDone ? ' (' + tr('Completed') + ')' : ''}`);
      const [x, y] = pt(a, R);
      svgEl('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: 6, class: 'dot' }, g);
      const [lx, ly] = pt(a, R + 11);
      const deg = (a * 180) / Math.PI - 90, flip = a > Math.PI;
      const t = svgEl('text', { x: lx.toFixed(1), y: ly.toFixed(1), dy: '0.35em', 'text-anchor': flip ? 'end' : 'start',
        transform: `rotate(${(flip ? deg + 180 : deg).toFixed(1)} ${lx.toFixed(1)} ${ly.toFixed(1)})`, class: 'code' }, g);
      t.textContent = id + (isDone ? ' ✓' : '');
    }));
    // the program in the middle
    const pg = node(nodes, 'p', 'n-prog', `${data.code} ${tr(data.program)}`);
    svgEl('circle', { cx: c, cy: c, r: PROG_R }, pg);
    svgEl('text', { x: c, y: c - 3, 'text-anchor': 'middle', class: 'strong' }, pg).textContent = data.code;
    svgEl('text', { x: c, y: c + 13, 'text-anchor': 'middle', class: 'small' }, pg).textContent = tr('{n} courses', { n: seen.size });
  }

  // ---------- network layout (clusters, like a co-occurrence / collaboration map) ----------
  // Every group is a big node in its own colour and every course a small node, coloured by the first group it is in
  // (its cluster). Lines join a group to its courses and the program to its groups; red arrows join a prerequisite to
  // the course it leads to. Positions come from a force simulation: linked nodes pull together, all nodes push apart,
  // so courses shared by several groups sit between them. Node size grows with the number of links.
  // The map zooms (buttons, Ctrl + wheel, pinch, + / - keys) and pans (drag); labels that would overlap are hidden
  // until there is room for them.
  const PALETTE = ['#e4572e', '#2a9d8f', '#d4a017', '#4c78a8', '#9c6ade', '#59a14f', '#d37295', '#8c6d31', '#17becf', '#f28e2b', '#7f7f7f', '#bcbd22'];
  const net = { sig: null, pos: null, k: 1, tx: 0, ty: 0, fitted: false, items: [], links: [], paint: null };
  const seeded = (s) => { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 10000) / 10000; }; };

  function netLayout(v, tall) {
    // nodes and links of this view
    const items = [{ key: 'p', kind: 'prog', r: 30, label: data.code }];
    const colorOf = {};
    let pi = 0;
    v.hubs.forEach((h) => { colorOf[h.key] = h.kind === 'core' ? '#000054' : h.kind === 'linked' ? '#9aa1ae' : PALETTE[pi++ % PALETTE.length]; });
    const firstHub = {}, ids = [];
    v.hubs.forEach((h) => h.members.forEach((id) => { if (!(id in firstHub)) { firstHub[id] = h; ids.push(id); } }));
    const links = [];
    v.hubs.forEach((h) => {
      links.push({ a: 'p', b: h.key, kind: 'prog', len: 150, w: 0.4 });
      h.members.forEach((id) => links.push({ a: h.key, b: 'c:' + id, kind: 'member', hub: h, own: firstHub[id] === h, len: firstHub[id] === h ? 55 : 95, w: firstHub[id] === h ? 1 : 0.45 }));
    });
    ids.forEach((id) => prereqOf[id].forEach((p) => { if (p in firstHub) links.push({ a: 'c:' + p, b: 'c:' + id, kind: 'prereq', len: 60, w: 0.6 }); }));
    const deg = {};
    links.forEach((l) => { deg[l.a] = (deg[l.a] || 0) + 1; deg[l.b] = (deg[l.b] || 0) + 1; });
    const short = (h) => h.label.replace(/^[^:]+:\s*/, '');
    const twice = new Set(v.hubs.map(short).filter((s, i, a) => a.indexOf(s) !== i));
    v.hubs.forEach((h) => { h.netLabel = twice.has(short(h)) ? h.label : short(h); });   // a major and a minor of the same name keep their type
    v.hubs.forEach((h) => items.push({ key: h.key, kind: 'hub', hub: h, color: colorOf[h.key], r: 9 + 2.2 * Math.sqrt(h.members.length), label: h.netLabel }));
    ids.forEach((id) => items.push({ key: 'c:' + id, kind: 'course', id, hub: firstHub[id], color: colorOf[firstHub[id].key], r: 3.5 + 1.6 * Math.sqrt(deg['c:' + id] || 1), label: id }));
    items.forEach((it) => { it.deg = deg[it.key] || 0; });

    // the same view as last time: keep the positions (and the zoom) so a redraw after a tick does not move anything
    const sig = (tall ? 'tall|' : 'wide|') + items.map((it) => it.key).join('|');
    if (sig === net.sig && net.pos) { items.forEach((it) => Object.assign(it, net.pos[it.key])); return { items, links, colorOf, same: true }; }

    // starting places: groups on a ring, their courses close around them (seeded, so the map is the same every time)
    const rnd = seeded(sig);
    const byKey = {};
    items.forEach((it) => { byKey[it.key] = it; });
    const hubsList = items.filter((it) => it.kind === 'hub');
    hubsList.forEach((it, i) => { const a = (2 * Math.PI * i) / hubsList.length; it.x = 260 * Math.cos(a); it.y = 260 * Math.sin(a); });
    byKey.p.x = 0; byKey.p.y = 0;
    items.filter((it) => it.kind === 'course').forEach((it) => { const h = byKey[it.hub.key]; it.x = h.x + (rnd() - 0.5) * 120; it.y = h.y + (rnd() - 0.5) * 120; });
    items.forEach((it) => { it.vx = 0; it.vy = 0; });
    const L = links.map((l) => ({ ...l, A: byKey[l.a], B: byKey[l.b] }));
    const n = items.length, STEPS = 360;
    for (let s = 0; s < STEPS; s++) {
      const heat = 1 - s / STEPS;
      for (let i = 0; i < n; i++) {                       // everything pushes everything apart; no overlap
        const a = items[i];
        for (let j = i + 1; j < n; j++) {
          const b = items[j];
          let dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
          if (d2 < 0.01) { dx = rnd() - 0.5; dy = rnd() - 0.5; d2 = 0.5; }
          const d = Math.sqrt(d2), min = a.r + b.r + 6;
          let f = 1800 / d2;
          if (d < min) f += (min - d) * 0.5;
          const fx = (dx / d) * f, fy = (dy / d) * f;
          a.vx += fx; a.vy += fy; b.vx -= fx; b.vy -= fy;
        }
      }
      L.forEach((l) => {                                  // links pull like springs
        const dx = l.B.x - l.A.x, dy = l.B.y - l.A.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
        const f = (d - l.len) * 0.04 * l.w, fx = (dx / d) * f, fy = (dy / d) * f;
        l.A.vx += fx; l.A.vy += fy; l.B.vx -= fx; l.B.vy -= fy;
      });
      items.forEach((it) => {
        // a light pull to the middle keeps the clusters together; weaker along the long side of the box
        it.vx -= it.x * (tall ? 0.0055 : 0.0022); it.vy -= it.y * (tall ? 0.0022 : 0.0055);
        const sp = Math.hypot(it.vx, it.vy), cap = 2 + 22 * heat;
        if (sp > cap) { it.vx *= cap / sp; it.vy *= cap / sp; }
        it.x += it.vx; it.y += it.vy;
        it.vx *= 0.55; it.vy *= 0.55;
      });
    }
    net.sig = sig;
    net.pos = {};
    items.forEach((it) => { net.pos[it.key] = { x: it.x, y: it.y }; });
    net.fitted = false;
    return { items, links, colorOf, same: false };
  }

  function drawNet(svg, v) {
    const done = new Set(loadState().done);
    const W = svg.clientWidth || 800, H = svg.clientHeight || 600;
    const { items, links, colorOf } = netLayout(v, H > W * 1.1);
    const byKey = {};
    items.forEach((it) => { byKey[it.key] = it; });
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.style.maxWidth = '';
    const gEdges = svgEl('g', { class: 'edges' }, svg);
    const gArrows = svgEl('g', { class: 'edges' }, svg);
    const gNodes = svgEl('g', { class: 'nodes' }, svg);
    links.forEach((l) => {
      const cls = l.kind === 'prog' ? 'e-prog' : l.kind === 'prereq' ? 'e-prereq' : `e-member k-${l.hub.kind}${l.own ? '' : ' e-shared'}`;
      l.el = svgEl('path', { class: 'edge ' + cls, 'data-a': l.a, 'data-b': l.b, style: l.hub ? `--c:${colorOf[l.hub.key]}` : '' }, l.kind === 'prereq' ? gArrows : gEdges);
      if (l.kind === 'prereq') l.el.setAttribute('marker-end', 'url(#arrow)');
      l.A = byKey[l.a]; l.B = byKey[l.b];
    });
    // big nodes last, so they sit on top
    items.slice().sort((a, b) => a.r - b.r).forEach((it) => {
      const isDone = it.kind === 'course' && done.has(it.id);
      let title;
      if (it.kind === 'prog') title = `${data.code} ${tr(data.program)}`;
      else if (it.kind === 'hub') title = `${it.hub.label} (${it.hub.members.filter((id) => done.has(id)).length}/${it.hub.members.length})`;
      else title = `${it.id} ${courseById[it.id].name}${isDone ? ' (' + tr('Completed') + ')' : ''}`;
      const g = svgEl('g', { class: `node n-${it.kind === 'prog' ? 'prog' : it.kind === 'hub' ? 'hub' : 'course'} k-${it.hub ? it.hub.kind : 'prog'}${isDone ? ' done' : ''}`,
        'data-key': it.key, tabindex: '0', role: 'button', 'aria-label': title, 'data-tip': title, style: it.color ? `--c:${it.color}` : '' }, gNodes);
      it.dot = svgEl('circle', { class: 'dot' }, g);
      it.text = svgEl('text', { class: it.kind === 'course' ? 'code' : 'net-label', 'text-anchor': 'middle' }, g);
      it.text.textContent = it.kind === 'course' ? it.label + (isDone ? ' ✓' : '') : it.kind === 'prog' ? data.code : cut(it.label, 26);
      it.font = it.kind === 'prog' ? 11 : it.kind === 'hub' ? 12 + Math.min(5, Math.sqrt(it.hub.members.length) * 0.7) : 9.5 + Math.min(3, it.deg * 0.35);
    });
    net.items = items;
    net.links = links;
    net.W = W; net.H = H;
    netLegend(v, colorOf, done);
    if (!net.fitted) netFit(false);
    netPaint();
  }

  // world -> screen: x * k + tx. Node sizes and fonts grow more slowly than the zoom, so zooming in makes room for labels.
  function netPaint() {
    const svg = document.querySelector('#graph');
    if (!svg.classList.contains('net')) return;
    const { k, tx, ty } = net, grow = Math.sqrt(k / (net.fitK || k));
    const small = Math.max(0.6, Math.min(1, net.W / 900));     // a narrow box (phone) draws smaller nodes and labels
    const S = (it) => [it.x * k + tx, it.y * k + ty];
    net.items.forEach((it) => {
      const [x, y] = S(it), r = it.r * small * Math.max(0.6, Math.min(2.2, grow));
      it.sx = x; it.sy = y; it.sr = r;
      it.dot.setAttribute('cx', x.toFixed(1)); it.dot.setAttribute('cy', y.toFixed(1)); it.dot.setAttribute('r', r.toFixed(1));
      it.fs = it.font * Math.max(0.82, small) * Math.max(0.85, Math.min(1.6, Math.pow(grow, 0.5)));
      if (it.kind === 'prog') it.fs = Math.min(it.fs, (r * 1.8) / (it.text.textContent.length * 0.62));   // the code fits inside the red circle
      it.text.setAttribute('font-size', it.fs.toFixed(1));
    });
    net.links.forEach((l) => {
      const { A, B } = l;
      let x1 = A.sx, y1 = A.sy, x2 = B.sx, y2 = B.sy;
      const dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy) || 1;
      if (l.kind === 'prereq') { x1 += (dx / d) * A.sr; y1 += (dy / d) * A.sr; x2 -= (dx / d) * (B.sr + 2); y2 -= (dy / d) * (B.sr + 2); }
      const bow = l.kind === 'prog' ? 0 : 0.12;           // a gentle curve, as in a citation map
      const qx = (x1 + x2) / 2 - dy * bow, qy = (y1 + y2) / 2 + dx * bow;
      l.el.setAttribute('d', `M${x1.toFixed(1)} ${y1.toFixed(1)}Q${qx.toFixed(1)} ${qy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`);
    });
    // labels: the program, groups and best-linked courses first. Each label tries a few places (on or below the node,
    // then above it); one that would overlap a shown label or a big node is hidden until zooming in makes room.
    const hasSel = svg.classList.contains('has-sel');
    const rank = (it) => (hasSel && it.dot.parentNode.classList.contains('hl') ? 1000 : 0) + (it.kind === 'prog' ? 900 : it.kind === 'hub' ? 500 + it.r : it.deg);
    const big = net.items.filter((it) => it.kind !== 'course').map((it) => ({ key: it.key, b: [it.sx - it.sr, it.sy - it.sr, it.sx + it.sr, it.sy + it.sr] }));
    const shown = [];
    const hit = (b, list) => list.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
    net.items.slice().sort((a, b) => rank(b) - rank(a)).forEach((it) => {
      const w = it.text.textContent.length * it.fs * (it.kind === 'course' ? 0.56 : 0.6), h = it.fs * 1.15;
      // centre lines of the places to try
      const spots = it.kind === 'prog' ? [it.sy]
        : it.kind === 'hub' ? [it.sy, it.sy + it.sr + h * 0.6, it.sy - it.sr - h * 0.6]
        : [it.sy + it.sr + h * 0.55, it.sy - it.sr - h * 0.55];
      const others = big.filter((o) => o.key !== it.key).map((o) => o.b);
      let place = null;
      if (it.sx < -w || it.sx > net.W + w) { it.text.style.display = 'none'; return; }
      const lx = Math.max(w / 2 + 2, Math.min(net.W - w / 2 - 2, it.sx));   // a label near the edge slides in rather than being cut
      for (const cy of spots) {
        const box = [lx - w / 2, cy - h / 2, lx + w / 2, cy + h / 2];
        if (box[3] < 0 || box[1] > net.H) continue;
        if (it.kind === 'prog' || (!hit(box, shown) && (it.kind !== 'course' || !hit(box, others)))) { place = { cy, box }; break; }
      }
      it.text.style.display = place ? '' : 'none';
      if (!place) return;
      shown.push(place.box);
      it.text.setAttribute('x', lx.toFixed(1));
      it.text.setAttribute('y', (place.cy + it.fs * 0.35).toFixed(1));
    });
  }

  function netFit(animate) {
    if (!net.items.length) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    net.items.forEach((it) => { x0 = Math.min(x0, it.x); y0 = Math.min(y0, it.y); x1 = Math.max(x1, it.x); y1 = Math.max(y1, it.y); });
    // node sizes and labels are in screen px, so only the centres are scaled: leave room around them for both
    // the group list floats over the bottom of the map (on wide screens): keep the map above it
    const leg = document.querySelector('.graph-wrap .net-legend');
    const below = leg && getComputedStyle(leg).position === 'absolute' ? leg.offsetHeight + 10 : 0;
    const pad = Math.min(50, net.W * 0.07), side = net.W > 600 ? 40 : 0, h = net.H - below;   // side: room for the zoom buttons
    const k = Math.min((net.W - 2 * pad - side) / (x1 - x0 || 1), (h - 2 * pad - 20) / (y1 - y0 || 1), 12);
    net.fitK = k;
    netGo(k, net.W / 2 - ((x0 + x1) / 2) * k, h / 2 - ((y0 + y1) / 2) * k, animate);
    net.fitted = true;
  }
  // move to a zoom and offset, smoothly unless the person asked for less motion
  let netAnim = 0;
  function netGo(k, tx, ty, animate) {
    cancelAnimationFrame(netAnim);
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!animate || reduce) { Object.assign(net, { k, tx, ty }); netPaint(); return; }
    const from = { k: net.k, tx: net.tx, ty: net.ty }, t0 = performance.now(), T = 260;
    const step = (now) => {
      const p = Math.min(1, (now - t0) / T), e = 1 - Math.pow(1 - p, 3);
      net.k = from.k + (k - from.k) * e; net.tx = from.tx + (tx - from.tx) * e; net.ty = from.ty + (ty - from.ty) * e;
      netPaint();
      if (p < 1) netAnim = requestAnimationFrame(step);
    };
    netAnim = requestAnimationFrame(step);
  }
  // zoom by a factor around a point of the map (screen px); kept between half the fitted size and 8 times it
  function netZoom(f, px, py, animate) {
    const fit = net.fitK || 1, k = Math.max(fit * 0.5, Math.min(fit * 8, net.k * f));
    if (px === undefined) { px = net.W / 2; py = net.H / 2; }
    const wx = (px - net.tx) / net.k, wy = (py - net.ty) / net.k;
    netGo(k, px - wx * k, py - wy * k, animate);
  }
  function netCenterOn(key) {
    const it = net.items.find((x) => x.key === key);
    if (!it) return;
    const k = Math.max(net.k, (net.fitK || 1) * 1.8);
    netGo(k, net.W / 2 - it.x * k, net.H / 2 - it.y * k, true);
  }
  // the colour of each group (its cluster), under the map; click one to select it
  function netLegend(v, colorOf, done) {
    const wrap = document.querySelector('.graph-wrap');
    let el = wrap.querySelector('.net-legend');
    if (!el) { el = document.createElement('div'); el.className = 'net-legend'; wrap.appendChild(el); }
    el.innerHTML = v.hubs.map((h) => `<button type="button" data-go="${esc(h.key)}"><i style="background:${colorOf[h.key]}"></i>${esc(h.netLabel || h.label)} <small>${h.members.filter((id) => done.has(id)).length}/${h.members.length}</small></button>`).join('');
  }

  // ---------- selecting ----------
  function highlight() {
    const svg = document.querySelector('#graph');
    svg.classList.toggle('has-sel', !!selected);
    svg.querySelectorAll('.hl').forEach((el) => el.classList.remove('hl'));
    svg.querySelectorAll('.sel').forEach((el) => el.classList.remove('sel'));
    info();
    if (!selected) { if (svg.classList.contains('net')) netPaint(); return; }
    const on = new Set([selected]);
    svg.querySelectorAll('.edge').forEach((e) => {
      const a = e.dataset.a, b = e.dataset.b;
      if (selected === 'p' || a === selected || b === selected) { e.classList.add('hl'); on.add(a); on.add(b); }
    });
    if (selected.startsWith('c:')) {   // the program -> group lines of the selected course's groups
      svg.querySelectorAll('.edge.e-prog').forEach((e) => { if (on.has(e.dataset.b)) { e.classList.add('hl'); on.add('p'); } });
    }
    svg.querySelectorAll('.node').forEach((n) => { if (on.has(n.dataset.key)) n.classList.add('hl'); });
    const me = svg.querySelector(`.node[data-key="${CSS.escape(selected)}"]`);
    if (me) me.classList.add('sel');
    if (svg.classList.contains('net')) netPaint();     // the highlighted nodes get their labels first
  }
  const courseBtn = (id) => `<button type="button" class="chip-btn" data-go="c:${esc(id)}"><b>${esc(id)}</b> ${esc(courseById[id].name)}</button>`;
  function info() {
    const el = document.querySelector('#graphInfo');
    const done = new Set(loadState().done);
    if (!selected) { el.innerHTML = `<p class="hint">${tr('Click a course or a group to see how it is linked.')}</p>`; return; }
    if (selected === 'p') {
      el.innerHTML = `<h3>${tr(data.program).startsWith(data.code) ? '' : esc(data.code) + ' · '}${esc(tr(data.program))}</h3><p>${tr('{n} courses', { n: courses.length })}, ${tr('{d} of {n} completed', { d: courses.filter((c) => done.has(c.id)).length, n: courses.length })}.</p>
        <p>${hubs.map((h) => `<button type="button" class="chip-btn" data-go="${esc(h.key)}">${esc(h.label)}</button>`).join(' ')}</p>`;
      return;
    }
    if (selected.startsWith('h:')) {
      const h = hubs.find((x) => x.key === selected) || (selected === 'h:linked' ? null : null);
      if (!h) { el.innerHTML = `<p class="hint">${tr('Courses outside this group that are a prerequisite of, or need, one of its courses.')}</p>`; return; }
      el.innerHTML = `<h3>${esc(h.label)}</h3>${h.rule ? `<p>${esc(tr(h.rule))}</p>` : ''}
        <p>${tr('{d} of {n} completed', { d: h.members.filter((id) => done.has(id)).length, n: h.members.length })}</p>
        <div class="chip-list">${h.members.slice().sort(order).map((id) => `<div>${courseBtn(id)}${done.has(id) ? ` <span class="ok-tick" title="${esc(tr('Completed'))}">✓</span>` : ''}</div>`).join('')}</div>`;
      return;
    }
    const id = selected.slice(2), c = courseById[id];
    const p = prereqOf[id], n = nextOf[id];
    el.innerHTML = `<h3>${esc(id)} ${esc(c.name)} ${done.has(id) ? `<span class="chip ok">✓ ${tr('Completed')}</span>` : ''}</h3>
      <p>${c.credits} ${tr('cp')} · ${c.required ? tr('core') : tr('elective')}${c.hn ? ` · ${tr('Hanoi code')} ${esc(c.hn)}` : ''}${semOf[id] ? ` · ${tr('Semester {n}', { n: semOf[id] })}` : ''}</p>
      <p><strong>${tr('In')}:</strong> ${(hubsOf[id] || []).map((h) => `<button type="button" class="chip-btn" data-go="${esc(h.key)}">${esc(h.label)}</button>`).join(' ')}</p>
      <p><strong>${tr('Prerequisites')}:</strong> ${p.length ? p.map(courseBtn).join(' ') : tr('none in this program')}
        ${c.prereq && c.prereq.text ? `<br><small class="muted">${esc(c.prereq.text)}${c.prereq.note ? ' — ' + esc(c.prereq.note) : ''}</small>` : ''}</p>
      <p><strong>${tr('Leads to')}:</strong> ${n.length ? n.map(courseBtn).join(' ') : tr('none in this program')}</p>`;
  }
  function select(key, scroll) {
    selected = key === selected ? null : key;
    if (key && !document.querySelector(`#graph .node[data-key="${CSS.escape(key)}"]`)) {   // not shown in this view: show everything
      document.querySelector('#graphShow').value = 'all'; draw(); selected = key; highlight();
    } else highlight();
    if (scroll && selected) {
      if (document.querySelector('#graph').classList.contains('net')) { netCenterOn(selected); document.querySelector('.graph-wrap').scrollIntoView({ block: 'nearest' }); }
      else document.querySelector(`#graph .node[data-key="${CSS.escape(selected)}"]`)?.scrollIntoView({ block: 'center', inline: 'nearest' });
    }
  }

  // ---------- controls ----------
  function setup() {
    const sel = document.querySelector('#graphShow');
    showOptions();
    sel.addEventListener('change', () => { selected = null; draw(); });
    const lay = document.querySelector('#graphLayout');
    try { const saved = localStorage.getItem(LAYOUT_KEY); lay.value = saved === 'list' || saved === 'net' ? saved : 'circle'; } catch (e) { /* circle */ }
    lay.addEventListener('change', () => {
      try { localStorage.setItem(LAYOUT_KEY, lay.value); } catch (e) { /* not remembered */ }
      draw();
      if (selected && lay.value === 'net') netCenterOn(selected);
      else if (selected) document.querySelector(`#graph .node[data-key="${CSS.escape(selected)}"]`)?.scrollIntoView({ block: 'center', inline: 'nearest' });
    });
    const svg = document.querySelector('#graph');
    svg.addEventListener('click', (e) => {
      if (dragged) { dragged = false; return; }        // the end of a drag that moved the map, not a click
      const n = e.target.closest('.node'); select(n ? n.dataset.key : null);
    });
    svg.addEventListener('keydown', (e) => {
      const n = e.target.closest('.node');
      if (n && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); select(n.dataset.key); }
      if (e.key === 'Escape') select(null);
      if (svg.classList.contains('net')) {
        if (e.key === '+' || e.key === '=') { e.preventDefault(); netZoom(1.4, undefined, undefined, true); }
        if (e.key === '-' || e.key === '_') { e.preventDefault(); netZoom(1 / 1.4, undefined, undefined, true); }
        if (e.key === '0') { e.preventDefault(); netFit(true); }
      }
    });
    setupNetControls(svg);
    // the details panel on the right folds into a narrow strip, giving the map the room
    const body = document.querySelector('.graph-body'), sideBtn = document.querySelector('#graphSideBtn');
    const setSide = (open) => {
      body.classList.toggle('side-closed', !open);
      sideBtn.setAttribute('aria-expanded', String(open));
      const label = tr(open ? 'Hide details' : 'Show details');
      sideBtn.title = label; sideBtn.setAttribute('aria-label', label);
    };
    let sideOpen = true;
    try { sideOpen = localStorage.getItem(SIDE_KEY) !== '0'; } catch (e) { /* open */ }
    setSide(sideOpen);
    sideBtn.addEventListener('click', () => {
      sideOpen = !sideOpen;
      setSide(sideOpen);
      try { localStorage.setItem(SIDE_KEY, sideOpen ? '1' : '0'); } catch (e) { /* not remembered */ }
    });
    document.querySelector('#graphInfo').addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) { selected = null; select(b.dataset.go, true); } });
    const find = document.querySelector('#graphFind');
    find.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const q = find.value.trim().toLowerCase();
      const c = q && courses.find((x) => x.id.toLowerCase() === q || (x.hn || '').toLowerCase() === q)
        || courses.find((x) => x.id.toLowerCase().includes(q) || x.name.toLowerCase().includes(q));
      if (c) { selected = null; select('c:' + c.id, true); }
    });
    draw();
  }
  // network layout: zoom buttons, Ctrl + wheel (or a trackpad pinch), two-finger pinch, and drag to move
  let dragged = false;
  function setupNetControls(svg) {
    const wrap = svg.closest('.graph-wrap');
    const bar = document.createElement('div');
    bar.className = 'net-zoom';
    bar.innerHTML = `<button type="button" data-z="in" aria-label="${esc(tr('Zoom in'))}" title="${esc(tr('Zoom in'))}">+</button>`
      + `<button type="button" data-z="out" aria-label="${esc(tr('Zoom out'))}" title="${esc(tr('Zoom out'))}">−</button>`
      + `<button type="button" data-z="fit" aria-label="${esc(tr('Fit to view'))}" title="${esc(tr('Fit to view'))}">⤢</button>`;
    wrap.appendChild(bar);
    const hint = document.createElement('div');
    hint.className = 'net-hint';
    hint.textContent = tr('Hold Ctrl (⌘ on Mac) and scroll to zoom; drag to move.');
    wrap.appendChild(hint);
    let hintTimer = 0;
    const flashHint = () => { hint.classList.add('show'); clearTimeout(hintTimer); hintTimer = setTimeout(() => hint.classList.remove('show'), 1600); };
    bar.addEventListener('click', (e) => {
      const b = e.target.closest('[data-z]');
      if (!b) return;
      if (b.dataset.z === 'fit') netFit(true); else netZoom(b.dataset.z === 'in' ? 1.4 : 1 / 1.4, undefined, undefined, true);
    });
    wrap.addEventListener('click', (e) => { const b = e.target.closest('.net-legend [data-go]'); if (b) { selected = null; select(b.dataset.go, true); } });
    const local = (e) => { const r = svg.getBoundingClientRect(); return [(e.clientX - r.left) * (net.W / r.width), (e.clientY - r.top) * (net.H / r.height)]; };
    svg.addEventListener('wheel', (e) => {
      if (!svg.classList.contains('net')) return;
      if (!e.ctrlKey && !e.metaKey) { flashHint(); return; }   // a plain wheel still scrolls the page
      e.preventDefault();
      hideTip();
      const [x, y] = local(e);
      netZoom(Math.exp(-e.deltaY * 0.0022), x, y, false);
    }, { passive: false });
    svg.addEventListener('dblclick', (e) => {
      if (!svg.classList.contains('net') || e.target.closest('.node')) return;
      const [x, y] = local(e);
      netZoom(e.shiftKey ? 1 / 1.8 : 1.8, x, y, true);
    });
    const pts = new Map();
    let start = null;
    svg.addEventListener('pointerdown', (e) => {
      if (!svg.classList.contains('net') || e.button > 0) return;
      pts.set(e.pointerId, local(e));
      start = { k: net.k, tx: net.tx, ty: net.ty, pts: new Map(pts), moved: 0 };
      svg.setPointerCapture(e.pointerId);
    });
    svg.addEventListener('pointermove', (e) => {
      if (!start || !pts.has(e.pointerId)) return;
      pts.set(e.pointerId, local(e));
      const now = [...pts.values()], was = [...start.pts.values()];
      if (now.length === 1 && was.length === 1) {
        const dx = now[0][0] - was[0][0], dy = now[0][1] - was[0][1];
        start.moved = Math.max(start.moved, Math.hypot(dx, dy));
        if (start.moved < 4) return;
        svg.classList.add('panning');
        hideTip();
        net.tx = start.tx + dx; net.ty = start.ty + dy;
        netPaint();
      } else if (now.length >= 2 && was.length >= 2) {     // pinch: zoom around the middle of the two fingers
        const d0 = Math.hypot(was[0][0] - was[1][0], was[0][1] - was[1][1]) || 1, d1 = Math.hypot(now[0][0] - now[1][0], now[0][1] - now[1][1]);
        const m0 = [(was[0][0] + was[1][0]) / 2, (was[0][1] + was[1][1]) / 2], m1 = [(now[0][0] + now[1][0]) / 2, (now[0][1] + now[1][1]) / 2];
        const fit = net.fitK || 1, k = Math.max(fit * 0.5, Math.min(fit * 8, start.k * (d1 / d0)));
        const wx = (m0[0] - start.tx) / start.k, wy = (m0[1] - start.ty) / start.k;
        net.k = k; net.tx = m1[0] - wx * k; net.ty = m1[1] - wy * k;
        start.moved = 99;
        hideTip();
        netPaint();
      }
    });
    const end = (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      if (start && start.moved >= 4) dragged = true;
      svg.classList.remove('panning');
      start = pts.size ? { k: net.k, tx: net.tx, ty: net.ty, pts: new Map(pts), moved: 99 } : null;
      setTimeout(() => { dragged = false; }, 0);     // only the click that ends this drag is skipped
    };
    svg.addEventListener('pointerup', end);
    svg.addEventListener('pointercancel', end);
    // the map's box changed size (window resized, info panel moved): keep the view, refit if it was never zoomed
    new ResizeObserver(() => {
      if (!svg.classList.contains('net') || !net.items.length) return;
      const W = svg.clientWidth, H = svg.clientHeight;
      if (!W || (W === net.W && H === net.H)) return;
      net.tx += (W - net.W) / 2; net.ty += (H - net.H) / 2;
      net.W = W; net.H = H;
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      netPaint();
    }).observe(svg);
  }

  let ready = false;
  const open = () => { if (!ready) { ready = true; setup(); } };
  box.addEventListener('toggle', () => {
    if (box.open) open();
    try { localStorage.setItem(OPEN_KEY, box.open ? '1' : '0'); } catch (e) { /* not remembered */ }
  });
  try { if (localStorage.getItem(OPEN_KEY) === '1') box.open = true; } catch (e) { /* closed */ }
  if (box.open) open();
  // the major or minors were changed above the map: show that choice
  document.addEventListener('course-choice', () => { if (!ready) return; selected = null; showOptions(); draw(); });
  // ticks changed on another page: redraw the ✓ marks
  window.addEventListener('storage', (e) => { if (ready && e.key === STORAGE_KEY) draw(); });

  // ---------- circle layout: the course name (or group name) over a dot as soon as the pointer or keyboard is on it ----------
  const tip = document.createElement('div');
  tip.className = 'graph-tip';
  tip.setAttribute('role', 'tooltip');
  document.body.appendChild(tip);
  // shown and hidden with a short fade and zoom (style.css: .graph-tip.show); the key of the item it describes
  let tipFor = null;
  const hideTip = () => { tip.classList.remove('show'); tipFor = null; };
  function showTip(n) {
    if (!n || !n.dataset.tip) { hideTip(); return; }
    if (tipFor === n.dataset.key) return;               // still on the same item
    tipFor = n.dataset.key;
    const key = n.dataset.key;
    if (key.startsWith('c:')) {
      const c = courseById[key.slice(2)];
      const done = n.classList.contains('done');
      tip.innerHTML = `<strong>${esc(c.id)}</strong> ${esc(c.name)}<small>${c.credits} ${tr('cp')} · ${c.required ? tr('core') : tr('elective')}${done ? ` · <span class="ok">✓ ${tr('Completed')}</span>` : ''}</small>`;
    } else tip.textContent = n.dataset.tip;
    // Placed outside the circle, beyond the course code (or the group's arc), along the line from the centre of the map
    // through the item, so it does not cover the map itself.
    const t = { width: tip.offsetWidth, height: tip.offsetHeight }, s = graphSvg.getBoundingClientRect();   // offset sizes: not shrunk by the zoom
    const cx = s.left + s.width / 2, cy = s.top + s.height / 2;
    const r = n.getBoundingClientRect();               // the dot and its code together
    const mx = r.left + r.width / 2, my = r.top + r.height / 2;
    let dx = mx - cx, dy = my - cy;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len; dy /= len;
    const GAP = 16;
    const W = document.documentElement.clientWidth, H = document.documentElement.clientHeight;
    // places to try: right, left, above and below the item (the dot and its code). Each is kept inside the window;
    // the one that does not cover the item and lies farthest from the middle of the map wins, so the map stays clear.
    const spots = n.dataset.key === 'p'
      ? [[mx - t.width / 2, r.bottom + GAP], [mx - t.width / 2, r.top - GAP - t.height]]
      : [[r.right + GAP, my - t.height / 2], [r.left - GAP - t.width, my - t.height / 2],
         [mx - t.width / 2 + dx * 30, r.top - GAP - t.height], [mx - t.width / 2 + dx * 30, r.bottom + GAP]];
    let best = null;
    spots.forEach(([px, py]) => {
      const x0 = Math.max(8, Math.min(px, W - t.width - 8)), y0 = Math.max(8, Math.min(py, H - t.height - 8));
      const covers = x0 < r.right + 4 && x0 + t.width > r.left - 4 && y0 < r.bottom + 4 && y0 + t.height > r.top - 4;
      const nx = Math.max(x0, Math.min(cx, x0 + t.width)), ny = Math.max(y0, Math.min(cy, y0 + t.height));
      const score = Math.hypot(nx - cx, ny - cy) - (covers ? 1e6 : 0);
      if (!best || score > best.score) best = { x: x0, y: y0, score };
    });
    const { x, y } = best;
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
    // grow out of the side that faces the item, and start again for each new item
    const ox = Math.max(0, Math.min(100, ((mx - x) / t.width) * 100)), oy = Math.max(0, Math.min(100, ((my - y) / t.height) * 100));
    tip.style.transformOrigin = `${ox.toFixed(0)}% ${oy.toFixed(0)}%`;
    tip.classList.remove('show');
    void tip.offsetWidth;                                // restart the transition
    tip.classList.add('show');
  }
  const graphSvg = document.querySelector('#graph');
  graphSvg.addEventListener('mouseover', (e) => { if (!graphSvg.classList.contains('panning')) showTip(e.target.closest('#graph.circle .node, #graph.net .node')); });
  graphSvg.addEventListener('mouseleave', hideTip);
  graphSvg.addEventListener('focusin', (e) => showTip(e.target.closest('#graph.circle .node, #graph.net .node')));
  graphSvg.addEventListener('focusout', hideTip);
  window.addEventListener('scroll', hideTip, true);
})();
