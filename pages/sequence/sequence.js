// sequence.js - recommended course order, year 1 to year 3, with a picker for the combination boxes.
// The order (semester 1 to 8) is fixed in data/sequence.csv. Starting term, breaks, major/minor choices and
// hand-picked courses are saved with the student's progress in the same localStorage entry (see ui.js).
if (!Array.isArray(data.sequence)) {
  document.querySelector('#sequence').innerHTML = `<p class="card warn">${tr('This page needs the course sequence of this program. Add its rows to data/sequence.csv and run tools/build_data.py.')}</p>`;
  throw new Error('program data has no sequence');
}
const SLOTS = SLOT_COUNT;
const STREAMS = data.ruleset === 'streams' || (data.ruleset === 'techoptions' && data.groups.length > 0);   // one group choice only
const NOGROUPS = !data.groups.length;                 // programs with no major or minor to choose
// label and stream flag for each open box, in order (programs without labels get plain boxes)
const slotMeta = data.sequence.flatMap((sem) => Array.from({ length: sem.open }, (_, k) => (sem.slots && sem.slots[k]) || {}));
const streamRank = {};                      // box index -> position among the boxes a stream/major fills
slotMeta.reduce((n, m, i) => { if (m.stream !== false && (!STREAMS || m.stream)) { streamRank[i] = n; return n + 1; } return n; }, 0);
const updateSaved = (changes) => saveState({ ...loadState(), ...changes });   // keep the rest of the saved progress

const saved = loadState();
const state = { done: saved.done, uni: saved.uni };
let start = saved.start || CONFIG.planTerms[0];
let { major, minors, breaks, slots } = saved;    // slot values are explained in clean() in ui.js
let active = -1;                           // box picked by clicking, waiting for a course
const picked = new Set();                  // courses selected in the picker (click, Shift+click for a range)
let anchor = null;                         // last course clicked, start of a Shift range
let visibleIds = [];                       // picker rows currently shown, in order
let folded = false;                        // course picker folded away (remembered in this browser)
try { folded = localStorage.getItem(FOLD_KEY) === '1'; } catch (e) { /* keep default */ }

const electives = data.courses.filter((c) => !c.required);

// Starting-term choices: from the first term in the schedule data, three years on.
function startOptions() {
  const first = Number(data.terms[0].split('-')[0]);
  const out = [];
  for (let y = first; y <= first + 2; y++) for (let t = 1; t <= CONFIG.termsPerYear; t++) out.push(`${y}-${t}`);
  if (!out.includes(start)) out.push(start);
  return out;
}

// a status word, and a one-character version that narrow cards show instead (see .off-short in style.css)
const offText = (full, short) => `<span class="off-full">${full}</span><span class="off-short" aria-hidden="true">${short}</span>`;

function offeringLine(id, term) {
  const o = Logic.offering(data, id, term);
  // short label on the card (the term is already beside the semester); the full sentence in the tooltip
  if (o === 'unscheduled') return `<small class="muted off-line" title="${esc(tr('No schedule yet for {term}', { term }))}">${offText(tr('No schedule yet'), '?')}</small>`;
  const ok = o === 'yes';
  return `<small class="${ok ? 'ok' : 'muted'} off-line" title="${esc(tr(ok ? 'offered {term}' : 'not offered {term}', { term }))}">${offText(tr(ok ? 'Offered' : 'Not offered'), ok ? '✓' : '✕')}</small>`;
}

// Inside of a course card, two compact lines: kind badge, code, credits and whether it runs that term; then the name.
// The note (why it was suggested) and "completed" go in the tooltip, so every card has the same small height.
function cardBody(c, kind, label, note, term, extra = '') {
  const done = state.done.includes(c.id);
  const tip = `${c.id} ${c.name} - ${tr('{n} cp', { n: c.credits })}${note}${done ? ' - ' + tr('completed') : ''}`;
  return `${extra}<div class="sc-top"><span class="kind ${kind}">${esc(label)}</span><strong>${esc(c.id)}</strong>
    <small class="cp">${tr('{n} cp', { n: c.credits })}</small>${done ? `<small class="ok off-line" title="${esc(tr('completed'))}">${offText(tr('completed'), '✓')}</small>` : offeringLine(c.id, term)}</div>
    <span class="sc-name" title="${esc(tip)}">${esc(c.name)}</span>`;
}

function courseCard(id, term) {
  const c = courseById[id];
  return `<div class="seq-card core ${state.done.includes(id) ? 'done' : ''}">${cardBody(c, 'core', tr(c.category || 'Core'), '', term)}</div>`;
}

// ---------- suggestions from the chosen major / minors ----------
function picks() { return major ? [groupById[major]] : [...new Set(minors)].map((id) => groupById[id]); }

function suggestions() {
  const used = new Set(), list = [], notes = [];
  for (const g of picks()) {
    const pool = [...g.mandatory, ...g.members].filter((id, i, arr) => arr.indexOf(id) === i)
      .filter((id) => courseById[id] && !courseById[id].required && !used.has(id));
    const take = pool.slice(0, g.need);
    take.forEach((id) => { used.add(id); list.push({ id, group: g }); });
    if (g.listMissing) notes.push(tr('{g} has no published course list.', { g: g.name }));
    else if (take.length < g.need) notes.push(tr('{g} offers only {n} course(s) that are not already core courses, so {m} more box(es) stay open.', { g: g.name, n: take.length, m: g.need - take.length }));
    else if (g.members.length > take.length) notes.push(tr('{g} lists {n} courses; {m} are suggested. Swap any of them using the course picker.', { g: g.name, n: g.members.length, m: g.need }));
  }
  return { list, notes };
}

// What each of the 8 combination boxes shows:
// hand-picked course > suggestion > completed electives not placed anywhere > university electives completed > open.
function resolveSlots() {
  const sug = suggestions();
  const manualIds = new Set(slots.filter((v) => courseById[v]));
  const chosen = picks();
  const out = slots.map((v, i) => {
    if (v === 'UNI') return { kind: 'uni', manual: true };
    if (v === 'none') return { kind: 'open' };
    if (courseById[v]) return { kind: 'course', id: v, manual: true, group: chosen.find((g) => g.members.includes(v)) || null };
    const s = streamRank[i] === undefined ? null : sug.list[streamRank[i]];
    if (s && !manualIds.has(s.id)) return { kind: 'course', id: s.id, manual: false, group: s.group };
    return { kind: 'open' };
  });
  // fill boxes left open (not cleared on purpose) with things the student already completed
  const placed = new Set(out.filter((o) => o.id).map((o) => o.id));
  const spare = data.courses.filter((c) => !c.required && state.done.includes(c.id) && !placed.has(c.id));
  let uniLeft = 0;                          // university electives are courses now (University elective 1-4), placed like any other
  out.forEach((o, i) => {
    if (o.kind !== 'open' || slots[i] === 'none') return;
    const next = spare.shift();
    if (next) { Object.assign(o, { kind: 'course', id: next.id, manual: false, auto: true, group: null }); return; }
    if (uniLeft > 0) { uniLeft--; Object.assign(o, { kind: 'uni', manual: false, auto: true, done: true }); }
  });
  return { slots: out, notes: sug.notes, hasSug: sug.list.length > 0 };
}

function slotCard(info, i, term) {
  const x = `<button class="x" data-clear="${i}" title="${tr('Remove from this box')}" aria-label="${tr('Remove')}">×</button>`;
  const cls = `data-slot="${i}"`;
  if (info.kind === 'course') {
    const c = courseById[info.id], done = state.done.includes(info.id);
    const kind = info.group ? info.group.type : (c.groups.length ? 'Option' : 'Elective');
    const why = info.group ? tr('suggested for {type}: {g}', { type: tr(info.group.type).toLowerCase(), g: esc(info.group.name) })
      : info.manual ? tr('chosen by you') : tr('completed course');
    return `<div class="seq-card suggest ${kind.toLowerCase()} ${done ? 'done' : ''} ${active === i ? 'active' : ''}" ${cls}>
      ${cardBody(c, kind.toLowerCase(), tr(kind), ' - ' + why, term, x)}</div>`;
  }
  if (info.kind === 'uni') {
    return `<div class="seq-card suggest option ${info.done ? 'done' : ''} ${active === i ? 'active' : ''}" ${cls}>
      ${info.auto ? '' : x}<div class="sc-top"><span class="kind option">${tr('University elective')}</span><strong class="any">${tr('Any RMIT course')}</strong>
      <small class="${info.done ? 'ok ' : ''}off-line">${info.done ? offText(tr('completed'), '✓') : offText(tr('chosen by you'), '')}</small></div>
      <span class="sc-name">${tr('Elective from another program')}</span></div>`;
  }
  const hint = tr('Drag a course here, or click this box and press Add on a course');
  return `<div class="seq-card slot ${active === i ? 'active' : ''}" ${cls}><div class="sc-top"><strong>${esc(tr(slotMeta[i].label || 'Combination course'))}</strong>
    <small class="off-line">${active === i ? tr('selected') : tr('open')}</small></div><span class="sc-name" title="${esc(hint)}">${hint}</span></div>`;
}

// ---------- render ----------
let lastResolved = null;
let lastNotes = '';                          // notes shown in the thought-bubble button last time

function render() {
  const ev = Logic.evaluate(data, state);
  const res = resolveSlots();
  lastResolved = res.slots;
  let slotIdx = 0;
  const placedSem = {};
  $('#sequence').innerHTML = [...new Set(data.sequence.map((x) => x.year))].map((y) => {
    const list = data.sequence.filter((s) => s.year === y);
    const t0 = Logic.termFor(start, list[0].sem, breaks), t1 = Logic.termFor(start, list[list.length - 1].sem, breaks);
    const sems = list.map((s) => {
      const term = Logic.termFor(start, s.sem, breaks);
      const hasBreak = breaks.includes(s.sem);
      const breakBtn = s.sem < 2 ? '' :
        `<button class="linkbtn" data-break="${s.sem}">${hasBreak ? tr('Remove break before') : tr('Add a break before')}</button>`;
      const open = Array.from({ length: s.open }, () => {
        const i = slotIdx++;
        if (res.slots[i].id) placedSem[res.slots[i].id] = s.sem;
        return slotCard(res.slots[i], i, term);
      }).join('');
      return `<div class="seq-sem"><div><h3>${tr('Semester {n}', { n: s.sem })}</h3><div class="term-name">${esc(term)}</div>${breakBtn}
        ${hasBreak ? `<small class="warn">${tr('one term break before this')}</small>` : ''}</div>
        <div class="seq-cards">${s.courses.map((id) => courseCard(id, term)).join('')}${open}</div></div>`;
    }).join('');
    // each year opens with a coloured band: the year, its semesters and the terms they fall in
    const range = list.length > 1 ? tr('Semesters {a}–{b}', { a: list[0].sem, b: list[list.length - 1].sem }) : tr('Semester {n}', { n: list[0].sem });
    return `<section class="seq-year card"><h2 class="year-band"><span class="yb-num">${tr('Year {n}', { n: y })}</span>
      <span class="yb-meta">${range} · ${esc(t0)}${t1 !== t0 ? ` → ${esc(t1)}` : ''}</span></h2>${sems}</section>`;
  }).join('');

  const filled = res.slots.filter((o) => o.kind !== 'open').length;
  const last = Logic.termFor(start, SEMESTERS, breaks);
  $('#summary').textContent = tr('{a} of {b} core courses completed; {c} of {d} boxes filled. Planned finish: {e}.',
    { a: ev.required.done, b: ev.required.total, c: filled, d: SLOTS, e: last });
  // only notes about the current choice show on the page; the general instructions are in the (i) beside the choice
  // notes about the current choice (for example "Cyber Security lists 10 courses; 8 are suggested…") wait in the
  // thought-bubble button beside the choice, with their count; the page keeps #pick-note for messages about the last action
  const noteText = res.notes.join('|');
  $('#noteList').innerHTML = res.notes.map((n) => `<span class="info-p">${esc(n)}</span>`).join('');
  $('#noteCount').textContent = res.notes.length || '';
  $('#noteTip').hidden = !res.notes.length;
  if (noteText && noteText !== lastNotes) {          // new notes: the button glows briefly so they are noticed
    const b = $('#noteTip .note-btn');
    b.classList.remove('fresh'); void b.offsetWidth; b.classList.add('fresh');
  }
  lastNotes = noteText;
  $('#pick-note').textContent = '';
  $('#pick-note').hidden = true;
  renderPool(placedSem);
}

// ---------- course picker ----------
const poolFilterOptions = () => optionsHtml([['all', tr('All elective courses')], ...(NOGROUPS ? [] : [['chosen', tr(STREAMS ? 'My minor stream' : 'My major / minors')]]),
  ...groupFilterPairs(), ...listFilterPairs()]);

function renderPool(placedSem) {
  const q = $('#pool-search').value.trim().toLowerCase();
  const f = $('#pool-filter').value || 'all';
  const chosenIds = new Set(picks().flatMap((g) => g.members));
  const list = electives.filter((c) => {
    if (!textMatch(c, q)) return false;
    if (f === 'chosen') return chosenIds.has(c.id);
    const l = filterList(f);
    if (l) return (c.lists || []).includes(l);
    const g = filterGroup(f);
    return g ? c.groups.includes(g) : true;
  });
  const showUni = false;                     // replaced by the University elective 1-4 courses
  visibleIds = (showUni ? ['UNI'] : []).concat(list.map((c) => c.id));
  [...picked].forEach((id) => { if (!visibleIds.includes(id)) picked.delete(id); });
  const uniRow = `<div class="pool-item ${picked.has('UNI') ? 'selected' : ''}" draggable="true" data-id="UNI">
    <div><strong>University elective</strong><div class="chips"><span class="chip muted">any course from other RMIT programs</span></div></div>
    <button class="add" data-add="UNI">Add</button></div>`;
  const rows = list.map((c) => {
    const where = placedSem[c.id];
    const chips = groupChips(c);
    return `<div class="pool-item ${where ? 'placed' : ''} ${picked.has(c.id) ? 'selected' : ''}" draggable="true" data-id="${esc(c.id)}">
      <div><strong>${esc(c.id)}</strong> ${esc(c.name)} <small>${tr('{n} cp', { n: c.credits })}</small>
        <div class="chips">${chips}${where ? `<span class="chip ok">${tr('in semester {n}', { n: where })}</span>` : ''}${state.done.includes(c.id) ? `<span class="chip req">${tr('completed')}</span>` : ''}</div></div>
      <button class="add" data-add="${esc(c.id)}">${where ? tr('Move') : tr('Add')}</button></div>`;
  }).join('');
  $('#pool-list').innerHTML = (showUni ? uniRow : '') + (rows || `<p class="empty">${tr('No courses match.')}</p>`);
  $('#pool-selection').innerHTML = picked.size
    ? `<strong>${tr('{n} selected', { n: picked.size })}</strong> <button class="add" id="add-selected">${tr('Add to boxes')}</button> <button class="linkbtn" id="clear-selected">${tr('Clear')}</button>`
    : '';
}

// ---------- placing courses ----------
function selectedIds() { return ['UNI', ...electives.map((c) => c.id)].filter((id) => picked.has(id)); }

// Put one or several courses into successive boxes. From a chosen box (clicked or dropped on) they replace what is
// there; otherwise they go into the open boxes in order.
function placeMany(ids, idx) {
  if (idx === undefined || idx < 0) idx = active;
  const targets = idx >= 0
    ? ids.map((_, k) => idx + k).filter((n) => n < SLOTS)
    : lastResolved.map((o, n) => (o.kind === 'open' ? n : -1)).filter((n) => n >= 0).slice(0, ids.length);
  if (!targets.length) { sayNow(tr('All combination boxes are full. Remove one with the × button, or drop the course onto a box to replace it.')); return; }
  const used = ids.slice(0, targets.length);
  used.forEach((id) => {
    if (id === 'UNI') return;
    slots = slots.map((v) => (v === id ? '' : v));                   // a course sits in one box only
    slots = slots.map((v, n) => (v === '' && lastResolved[n] && lastResolved[n].id === id ? 'none' : v));
  });
  used.forEach((id, k) => { slots[targets[k]] = id; });
  active = -1; picked.clear(); anchor = null;
  updateSaved({ slots }); render();
  if (used.length < ids.length) sayNow(tr('{n} selected course(s) did not fit in the remaining boxes.', { n: ids.length - used.length }));
}
// a message about what the student just did: shown on the page at once (cleared by the next redraw)
function sayNow(text) { $('#pick-note').textContent = text; $('#pick-note').hidden = false; }
const place = (id, idx) => placeMany([id], idx);

// ---------- controls ----------
// One drop-down for the major and the minors, as checkboxes: a major (one only) or up to two minors.
// Programs with streams take one minor stream only; programs without groups hide the drop-down.
const MAX_MINORS = STREAMS ? 1 : 2;
const majors = data.groups.filter((g) => g.type === 'Major');
const minorGroups = data.groups.filter((g) => g.type === 'Minor');
function choiceText() {
  if (major) return `${tr('Major')}: ${groupById[major].name}`;
  if (minors.length) return `${tr(STREAMS ? (data.labels.group || 'Minor stream') : (minors.length > 1 ? 'Minors' : 'Minor'))}: ${minors.map((id) => groupById[id].name).join(', ')}`;
  return tr(STREAMS ? (data.labels.noGroup || 'No stream (IT route)') : 'No major or minor yet');
}
function drawChoices() {
  if (NOGROUPS) { $('#groupPickWrap').hidden = true; return; }
  if (STREAMS) $('#groupPickLabel').textContent = tr(data.labels.group || 'Minor stream');
  $('#groupPickBtn').textContent = choiceText();
  const box = (g, kind) => {
    const on = kind === 'major' ? major === g.id : minors.includes(g.id);
    const full = kind === 'minor' && !on && minors.length >= MAX_MINORS && MAX_MINORS > 1;   // two minors already: choose one off first
    return `<label class="pick-item${full ? ' off' : ''}"><input type="checkbox" data-kind="${kind}" value="${esc(g.id)}" ${on ? 'checked' : ''} ${full ? 'disabled' : ''}>
      <span>${esc(g.name)} <small class="muted">${tr('{n} courses', { n: g.need || g.members.length })}</small></span></label>`;
  };
  $('#groupPickPanel').innerHTML =
    (majors.length && !STREAMS ? `<fieldset><legend>${tr('Major (choose one)')}</legend>${majors.map((g) => box(g, 'major')).join('')}</fieldset>` : '') +
    (minorGroups.length ? `<fieldset><legend>${tr(STREAMS ? 'Choose one' : 'Minors (up to 2)')}</legend>${minorGroups.map((g) => box(g, 'minor')).join('')}</fieldset>` : '') +
    `<p class="pick-foot">${!STREAMS && majors.length ? `<small class="muted">${tr('A major fills all elective boxes, so choosing one clears the minors, and the other way round.')}</small>` : ''}
      <button type="button" class="linkbtn" id="groupPickClear" ${major || minors.length ? '' : 'disabled'}>${tr('Clear')}</button>
      <button type="button" class="linkbtn" id="groupPickDone">${tr('Done')}</button></p>`;
}
function choose(nextMajor, nextMinors) {
  major = nextMajor; minors = nextMinors;
  // choosing a major or minors replaces whatever was in the combination boxes with that group's courses
  if (picks().length) { slots = Array(SLOTS).fill(''); active = -1; }
  updateSaved({ major, minors, slots }); drawChoices(); render();
  document.dispatchEvent(new CustomEvent('course-choice'));   // the course map follows the choice (graph.js)
}
$('#groupPickPanel').addEventListener('change', (e) => {
  const cb = e.target.closest('input[type=checkbox]');
  if (!cb) return;
  if (cb.dataset.kind === 'major') choose(cb.checked ? cb.value : '', []);
  else {
    let next = cb.checked ? [...minors, cb.value] : minors.filter((id) => id !== cb.value);
    if (next.length > MAX_MINORS) next = next.slice(-MAX_MINORS);   // one stream only: the new one replaces the old
    choose('', next);
  }
  $('#groupPickPanel').querySelector(`input[value="${CSS.escape(cb.value)}"]`)?.focus();
});
$('#groupPickPanel').addEventListener('click', (e) => {
  if (e.target.id === 'groupPickClear') choose('', []);
  if (e.target.id === 'groupPickDone') { $('#groupPick').open = false; $('#groupPickBtn').focus(); }
});
document.addEventListener('click', (e) => { if ($('#groupPick').open && !$('#groupPickWrap').contains(e.target)) $('#groupPick').open = false; });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#groupPick').open) { $('#groupPick').open = false; $('#groupPickBtn').focus(); } });

$('#program').textContent = data.code;          // red badge beside the page title; the full name shows on hover
$('#program').title = tr(data.program);
// each swatch and its label stay together when the legend wraps on a narrow screen
const legendItem = (cls, label) => `<span class="lg ${cls}">${esc(label)}</span>`;   // a small card in the same colours as the course cards below
$('.legend').innerHTML = legendItem('core', L('core')) +
  (NOGROUPS ? '' : (STREAMS ? '' : legendItem('major', tr('Major course'))) + legendItem('minor', tr(STREAMS ? 'Stream course' : 'Minor course'))) +
  legendItem('slot', tr('Open slot')) + legendItem('done', tr('Completed'));
if (data.sequenceNote) $('#seq-note').textContent = tr(data.sequenceNote);
$('#start').innerHTML = startOptions().map((t) => `<option ${t === start ? 'selected' : ''}>${esc(t)}</option>`).join('');
$('#pool-filter').innerHTML = poolFilterOptions();
drawChoices();
$('#start').addEventListener('change', (e) => { start = e.target.value; updateSaved({ start }); render(); });
$('#pool-search').addEventListener('input', render);
$('#pool-filter').addEventListener('change', render);
$('#pool-reset').addEventListener('click', () => { slots = Array(SLOTS).fill(''); active = -1; updateSaved({ slots }); render(); });

$('#sequence').addEventListener('click', (e) => {
  const clr = e.target.closest('[data-clear]');
  if (clr) { slots[Number(clr.dataset.clear)] = 'none'; active = -1; updateSaved({ slots }); render(); return; }
  const br = e.target.closest('[data-break]');
  if (br) {
    const n = Number(br.dataset.break);
    breaks = breaks.includes(n) ? breaks.filter((b) => b !== n) : [...breaks, n].sort((a, b) => a - b);
    updateSaved({ breaks }); render(); return;
  }
  const box = e.target.closest('[data-slot]');
  if (box && !folded) { const i = Number(box.dataset.slot); active = active === i ? -1 : i; render(); }
});

// drag and drop (mouse); touch screens use the Add button instead
$('#pool-list').addEventListener('mousedown', (e) => { if (e.shiftKey) e.preventDefault(); });   // no text selection on Shift+click
$('#pool-list').addEventListener('click', (e) => {
  const b = e.target.closest('[data-add]');
  if (b) {
    const id = b.dataset.add;
    if (picked.has(id) && picked.size > 1) placeMany(selectedIds()); else place(id);
    return;
  }
  const row = e.target.closest('.pool-item');
  if (!row) return;
  const id = row.dataset.id;
  if (e.shiftKey && anchor && visibleIds.includes(anchor)) {          // range from the last clicked course
    const a = visibleIds.indexOf(anchor), z = visibleIds.indexOf(id);
    const range = visibleIds.slice(Math.min(a, z), Math.max(a, z) + 1);
    if (!(e.ctrlKey || e.metaKey)) picked.clear();
    range.forEach((x) => picked.add(x));
  } else if (e.ctrlKey || e.metaKey) {                                // add or remove one course
    if (picked.has(id)) picked.delete(id); else picked.add(id);
    anchor = id;
  } else {                                                            // plain click: select only this one (or deselect it)
    const only = picked.size === 1 && picked.has(id);
    picked.clear();
    if (!only) picked.add(id);
    anchor = id;
  }
  render();
});
$('#pool').addEventListener('click', (e) => {
  if (e.target.id === 'add-selected') placeMany(selectedIds());
  if (e.target.id === 'clear-selected') { picked.clear(); anchor = null; render(); }
});
$('#pool-list').addEventListener('dragstart', (e) => {
  const item = e.target.closest('.pool-item');
  if (!item) return;
  const id = item.dataset.id;
  e.dataTransfer.setData('text/plain', picked.has(id) && picked.size > 1 ? selectedIds().join(',') : id);   // drag the whole selection
  e.dataTransfer.effectAllowed = 'copy';
});
$('#sequence').addEventListener('dragover', (e) => {
  const box = e.target.closest('[data-slot]');
  if (!box) return;
  e.preventDefault();
  box.classList.add('over');
});
$('#sequence').addEventListener('dragleave', (e) => { const b = e.target.closest('[data-slot]'); if (b) b.classList.remove('over'); });
$('#sequence').addEventListener('drop', (e) => {
  const box = e.target.closest('[data-slot]');
  if (!box) return;
  e.preventDefault();
  const ids = e.dataTransfer.getData('text/plain').split(',').filter((id) => id === 'UNI' || (courseById[id] && !courseById[id].required));
  box.classList.remove('over');
  if (ids.length) placeMany(ids, Number(box.dataset.slot));
});

// fold / unfold the course picker
function setFolded(v) {
  folded = v;
  try { localStorage.setItem(FOLD_KEY, v ? '1' : '0'); } catch (e) { /* not saved */ }
  document.querySelector('.seq-layout').classList.toggle('folded', v);
  const b = $('#pool-toggle');
  b.setAttribute('aria-expanded', String(!v));
  b.textContent = v ? '◀ ' + tr('Pick courses') : tr('Fold') + ' ▶';
  if (v && active >= 0) { active = -1; render(); }
}
// ---------- download the chosen sequence ----------
// One row per course or box, in plan order, with what the page shows: where it sits, what it is, and its status.
function planRows() {
  const res = resolveSlots();
  const rows = [];
  let i = 0;
  data.sequence.forEach((s) => {
    const term = Logic.termFor(start, s.sem, breaks);
    const base = { year: s.year, sem: s.sem, term, brk: breaks.includes(s.sem) };
    const status = (id) => {
      if (state.done.includes(id)) return tr('Completed');
      const o = Logic.offering(data, id, term);
      return o === 'unscheduled' ? tr('No schedule yet') : tr(o === 'yes' ? 'Offered' : 'Not offered');
    };
    s.courses.forEach((id) => {
      const c = courseById[id];
      rows.push({ ...base, code: c.id, name: c.name, cp: c.credits, type: tr(c.category || 'Core'), group: '', status: status(id) });
    });
    for (let k = 0; k < s.open; k++, i++) {
      const o = res.slots[i];
      if (o.kind === 'course') {
        const c = courseById[o.id];
        const type = o.group ? tr(o.group.type) : tr(c.groups.length ? 'Option' : 'Elective');
        const how = o.group ? tr('suggested for {type}: {g}', { type: tr(o.group.type).toLowerCase(), g: o.group.name }) : o.manual ? tr('chosen by you') : tr('completed course');
        rows.push({ ...base, code: c.id, name: c.name, cp: c.credits, type, group: how, status: status(o.id) });
      } else if (o.kind === 'uni') {
        rows.push({ ...base, code: '', name: tr('Any RMIT course'), cp: '', type: tr('University elective'), group: tr('Elective from another program'), status: o.done ? tr('Completed') : tr('chosen by you') });
      } else {
        rows.push({ ...base, code: '', name: tr(slotMeta[i].label || 'Combination course'), cp: '', type: tr('Open combination box'), group: '', status: tr('open') });
      }
    }
  });
  return rows;
}
const fileStem = () => `course-sequence-${data.code}-${start}`.replace(/[^A-Za-z0-9._-]+/g, '-');
function planFacts() {
  const name = (loadState().name || '').trim();
  return [
    [tr('Program'), tr(data.program).startsWith(data.code) ? tr(data.program) : `${data.code} ${tr(data.program)}`],
    [tr('Student name'), name || '—'],
    [tr('Starting term (semester 1)'), start],
    [NOGROUPS ? '' : tr(STREAMS ? (data.labels.group || 'Minor stream') : 'Major or minors'), NOGROUPS ? '' : choiceText()],
    [tr('Breaks before semester'), breaks.length ? breaks.slice().sort((a, b) => a - b).join(', ') : '—'],
    [tr('Planned finish'), Logic.termFor(start, SEMESTERS, breaks)],
    [tr('Date'), new Date().toLocaleDateString(I18N.locale)],
  ].filter((f) => f[0]);
}
// Excel opens a UTF-8 CSV with a byte-order mark correctly (Vietnamese names included)
function downloadCsv() {
  const q = (v) => { const s = String(v ?? ''); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const lines = planFacts().map((f) => f.map(q).join(','));
  lines.push('');
  lines.push([tr('Year'), tr('Plan semester'), tr('Calendar term'), tr('Code'), tr('Course'), tr('Credit points'), tr('Type'), tr('Note'), tr('Status')].map(q).join(','));
  planRows().forEach((r) => lines.push([r.year, r.sem, r.term + (r.brk ? ` (${tr('one term break before this')})` : ''), r.code, r.name, r.cp, r.type, r.group, r.status].map(q).join(',')));
  const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: fileStem() + '.csv' });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
// PDF: the browser's print dialog ("Save as PDF"), with a header block that only shows on paper
function printPlan() {
  $('#seq-report').innerHTML = `<h2>${tr('Course sequence')}</h2><dl>${planFacts().map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
  const title = document.title;
  document.title = fileStem();                   // the suggested PDF file name
  window.print();
  setTimeout(() => { document.title = title; }, 500);
}
$('#seqPdf').addEventListener('click', printPlan);
// Student name: the same saved name as My progress (and the one My transcript fills in when it is empty)
const nameBox = $('#seqName');
nameBox.value = saved.name || '';
nameBox.addEventListener('input', () => updateSaved({ name: nameBox.value.slice(0, 80) }));
// changed on another page open in another tab: show it here too (unless the student is typing here)
window.addEventListener('storage', (e) => {
  if (e.key === STORAGE_KEY && document.activeElement !== nameBox) nameBox.value = loadState().name || '';
});
$('#seqCsv').addEventListener('click', downloadCsv);

// restart everything: ticks, plans, name, starting term, breaks, major/minors and hand-picked boxes
$('#restart').addEventListener('click', () => { if (restartPlanner()) location.reload(); });
$('#pool-toggle').addEventListener('click', () => setFolded(!folded));
setFolded(folded);
render();
