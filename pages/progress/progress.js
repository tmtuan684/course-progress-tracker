// index.js - the user interface: keeps the state, saves it, and draws the page.
// All degree rules live in logic.js; shared helpers and the saved progress live in ui.js.

const nextTerm = CONFIG.planTerms[0];
let state = loadState();
const save = () => saveState(syncUni(state));

// ---------- progress panel ----------
function bar(n, total, cls = '') {
  const pct = total ? Math.min(100, Math.round((n / total) * 100)) : 0;
  return `<div class="bar ${cls}"><div style="width:${pct}%"></div></div>`;
}

// Study path card: which way of finishing the electives the student follows, and how completed courses are used in it.
function pathCard(ev) {
  const defs = Logic.pathDefs(data);
  const def = defs.find((p) => p.id === state.path);
  const picks = def ? def.picks.map((pk, i) => {
    const opts = data.groups.filter((g) => Logic.pickOK(pk, g))
      .map((g) => `<option value="${esc(g.id)}" ${state.pathGroups[i] === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('');
    return `<label>${esc(tr(pk.label))} <select class="pathgroup" data-i="${i}"><option value="">${tr('Choose…')}</option>${opts}</select></label>`;
  }).join('') : '';
  const suggested = !state.path && ev.autoPath;   // no path chosen: the best fit is shown in the same way, marked as a suggestion
  const p = suggested ? ev.autoPath : ev.path;
  let detail = '';
  if (p && p.incomplete) detail = `<p class="hint">${esc(tr('Choose {what} to check this path.', { what: def.picks.map((x) => tr(x.label)).join(tr(' and ')) }))}</p>`;
  else if (p) {
    detail = `<ul class="groups">${p.roles.map((r) => `<li class="group ${r.have + r.uni >= r.need ? 'done' : ''}">
        <div class="row"><span>${esc(r.label)}</span><strong>${r.have}${r.uni ? ' + ' + tr('{n} university', { n: r.uni }) : ''} / ${r.need}</strong></div>${bar(r.have + r.uni, r.need)}
        ${r.courses.length ? `<small>${r.courses.map((id) => esc(id)).join(', ')}</small>` : ''}</li>`).join('')}
      ${p.uni.need ? `<li class="group ${p.uni.have >= p.uni.need ? 'done' : ''}"><div class="row"><span>${tr('University electives')}</span><strong>${Math.min(p.uni.have, p.uni.need)} / ${p.uni.need}</strong></div>${bar(p.uni.have, p.uni.need)}</li>` : ''}</ul>
      <p class="result">${p.met ? tr('This path is complete') : tr('This path needs {n} more course(s)', { n: p.left })}</p>
      ${p.extra.length ? `<p class="hint">${tr('Completed but not counted in this path: {list}. Change a course\'s role in the list below if one should count.', { list: p.extra.map((id) => esc(id)).join(', ') })}</p>` : ''}`;
  }
  return `<div class="card ${p && p.met ? 'done' : ''}">
    <h2>${tr('Study path')}</h2>
    ${suggested ? `<p class="hint suggested">${tr('Suggested path (best fit for your courses so far):')} <strong>${esc(tr(p.def.label))}</strong>${p.sel.length ? ' (' + p.sel.map((id) => esc(groupById[id].name)).join(', ') + ')' : ''}. ${tr('Choose your own path below to change it.')}</p>` : ''}
    <label>${tr('Path')} <select id="path"><option value="">${tr('Not chosen (any path counts)')}</option>${defs.map((d) =>
      `<option value="${esc(d.id)}" ${d.id === state.path ? 'selected' : ''}>${esc(tr(d.label))}</option>`).join('')}</select></label>
    ${picks}${detail}</div>`;
}

// Majors / minors shown in the Electives card: those of the chosen path, or of the suggested path when none is chosen.
// A slot the student has filled shows only the major / minor picked for it; an open slot shows every one that fits.
function pathShows(group, ev) {
  const def = state.path ? Logic.pathDefs(data).find((p) => p.id === state.path) : ev.autoPath && ev.autoPath.def;
  if (!def) return true;
  if (def.id === 'any-minors') return group.type === 'Minor';   // BH120: the four courses may come from any minors
  const picked = state.path ? state.pathGroups : [];
  return def.picks.some((pk, i) => (picked[i] && groupById[picked[i]] ? picked[i] === group.id : Logic.pickOK(pk, group)));
}

function renderProgress() {
  const ev = Logic.evaluate(data, state);
  const shown = ev.statuses.filter((s) => pathShows(s.group, ev));
  const allPicked = state.path && shown.length && shown.every((s) => state.pathGroups.includes(s.group.id));   // already shown in the Study path card
  const groupRows = shown.map((s) => {
    const cls = s.met ? (s.group.type === 'Major' ? 'major done' : 'minor done') : '';
    const warn = s.group.listMissing
      ? `<small class="warn">${tr('No course list published for this minor')}</small>`
      : s.mandatoryMissing.length
        ? `<small class="warn">${tr('Needs {list}', { list: s.mandatoryMissing.map((id) => esc(courseById[id].name)).join(', ') })}</small>` : '';
    return `<li class="group ${cls}">
      <div class="row"><span>${esc(groupLabel(s.group))}</span><strong>${s.n} / ${s.need}</strong></div>
      ${bar(s.n, s.need, s.group.type.toLowerCase())}${warn}</li>`;
  }).join('');

  $('#progress').innerHTML = `
    <div class="card ${ev.required.done === ev.required.total ? 'done' : ''}">
      <h2>${tr('Core courses')}</h2>
      <div class="row"><span>${esc(L('core'))}</span><strong>${ev.required.done} / ${ev.required.total}</strong></div>
      ${bar(ev.required.done, ev.required.total, 'required')}
    </div>

    ${pathCard(ev)}

    ${shown.length && !allPicked ? `<div class="card">
      <h2>${esc(L('electives'))}</h2>
      <p class="hint">${tr(state.path ? 'Majors and minors of the chosen path.' : 'Majors and minors of the suggested path.')}</p>
      <ul class="groups">${groupRows}</ul>
    </div>` : ''}`;

  drawCredits(ev);
}

// Credit points: one bar in the fixed student bar, filled by Core, program electives and university electives,
// so it stays visible while ticking. Built once and then updated, so the segments slide instead of jumping.
function drawCredits(ev) {
  const box = $('#credits');
  const optionsName = tr({ electives8: 'Major / minor / program options', cs: 'Major / minor / program options', streams: 'IT, stream & general options',
    techoptions: data.groups.length ? 'Minor courses' : 'Technical options' }[data.ruleset] || 'Program options');
  const parts = [
    { key: 'core', label: tr('Core'), cp: ev.credits.required, n: ev.required.done },
    { key: 'prog', label: tr('Program electives'), detail: optionsName, cp: ev.credits.programOptions, n: ev.D },
    { key: 'uni', label: tr('University electives'), cp: ev.credits.university, n: ev.U },   // placeholders ticked + courses counted as university electives
  ];
  const total = ev.credits.total, courses = parts.reduce((t, x) => t + x.n, 0);
  const courseCount = (n) => tr(n === 1 ? '{n} course' : '{n} courses', { n });
  if (!box.querySelector('.credit-bar')) {
    box.innerHTML = `
      <span class="credits-title">${tr('Credit points')}</span>
      <div class="credit-meter">
        <div class="credit-bar" role="progressbar" aria-valuemin="0" aria-label="${esc(tr('Credit points'))}">
          ${parts.map((x) => `<span class="seg ${x.key}"></span>`).join('')}
        </div>
        <ul class="credit-legend">
          ${parts.map((x) => `<li class="${x.key}"><i aria-hidden="true"></i><span>${esc(x.label)}</span> <strong></strong></li>`).join('')}
        </ul>
      </div>
      <span class="credit total"><small>${tr('Total')}</small><strong></strong><em></em></span>`;
  }
  const scale = Math.max(PROGRAM_CREDITS, total) || 1;
  const tip = (x) => `${x.detail ? `${x.label} (${x.detail})` : x.label}: ${tr('{n} cp', { n: x.cp })}, ${courseCount(x.n)}`;
  const bar = box.querySelector('.credit-bar');
  bar.setAttribute('aria-valuemax', PROGRAM_CREDITS);
  bar.setAttribute('aria-valuenow', total);
  bar.setAttribute('aria-valuetext', `${total} / ${PROGRAM_CREDITS}. ` + parts.map(tip).join('; '));
  for (const x of parts) {
    const seg = box.querySelector(`.seg.${x.key}`), li = box.querySelector(`.credit-legend .${x.key}`);
    seg.style.width = (x.cp / scale * 100) + '%';
    seg.title = li.title = tip(x);
    li.querySelector('strong').textContent = x.cp;
  }
  box.querySelector('.total strong').textContent = `${total} / ${PROGRAM_CREDITS}`;
  box.querySelector('.total em').textContent = courseCount(courses);
}

// ---------- course list ----------
const filterOptions = () => [['all', tr('All courses')], ['todo', tr('Not completed')], ['next', tr('Offered {term} (not completed)', { term: nextTerm })],
  ['required', tr('Core courses')], ...groupFilterPairs(), ...listFilterPairs()];

function matches(c, filter, q) {
  if (!textMatch(c, q)) return false;
  const done = state.done.includes(c.id);
  if (filter === 'todo') return !done;
  if (filter === 'next') return !done && Logic.offeredIn(data, c.id, nextTerm);
  if (filter === 'required') return c.required;
  const l = filterList(filter);
  if (l) return (c.lists || []).includes(l);
  const g = filterGroup(filter);
  return g ? c.groups.includes(g) : true;
}

function offeredBadge(c) {
  if (c.uni) return `<span class="chip muted">${tr('offered by other schools')}</span>`;
  if (!data.offerings[c.id]) return `<span class="chip muted">${tr('no schedule data')}</span>`;
  return Logic.offeredIn(data, c.id, nextTerm)
    ? `<span class="chip ok">${tr('offered {term}', { term: nextTerm })}</span>` : `<span class="chip muted">${tr('not {term}', { term: nextTerm })}</span>`;
}

// Role of a completed elective in the chosen path: automatic, or the student's own choice.
function roleSelect(c, evp, chosenOK) {
  const auto = evp.assigned[c.id];
  const own = state.roles[c.id] || '';
  const opts = chosenOK
    ? [...evp.roles.filter((r, i, a) => a.findIndex((x) => x.role === r.role) === i && Logic.eligible(data, r.role).has(c.id)),
      ...(c.uni ? [] : [{ role: 'uni', label: Logic.roleLabel(data, 'uni') }])]     // any course may count as a university elective
    : Logic.rolesFor(data, c);                    // no path chosen yet: every role this course can play in the program
  return `<select class="roleSel" aria-label="${esc(tr('Role of {name}', { name: c.name }))}">
    <option value="">${esc(tr('Auto: {role}', { role: auto ? Logic.roleLabel(data, auto) : tr('not counted') }))}</option>
    ${opts.map((r) => `<option value="${esc(r.role)}" ${own === r.role ? 'selected' : ''}>${esc(tr('Counts as {role}', { role: r.label }))}</option>`).join('')}
    <option value="none" ${own === 'none' ? 'selected' : ''}>${tr('Do not count')}</option></select>`;
}

function renderList() {
  const evAll = Logic.evaluate(data, state);
  const chosenOK = evAll.path && !evAll.path.incomplete;
  const evp = chosenOK ? evAll.path : evAll.autoPath;     // the chosen path, or the best fit when none is chosen (or it is not set up yet)
  const pathOn = evp && !evp.incomplete;
  const filter = $('#filter').value || 'all';
  const q = $('#search').value.trim().toLowerCase();
  const rows = data.courses.filter((c) => matches(c, filter, q)).map((c) => {
    const done = state.done.includes(c.id);
    const term = state.plan[c.id] || '';
    const check = Logic.planCheck(data, state, c.id, term);
    const chips = (c.required ? `<span class="chip req">${tr('core')}</span>` : '') + groupChips(c);
    return `<div class="course ${done ? 'done' : ''}" data-id="${esc(c.id)}">
      <input type="checkbox" class="tick" aria-label="${esc(tr('Completed: {name}', { name: c.name }))}" ${done ? 'checked' : ''}>
      <div class="info">
        <div class="title"><strong>${esc(c.id)}</strong> ${esc(c.name)} <small>${tr('{n} cp', { n: c.credits })}</small></div>
        <div class="chips">${chips}${offeredBadge(c)}</div>
      </div>
      <div class="plan">
        ${done && pathOn && !c.required ? roleSelect(c, evp, chosenOK) : `<select class="planSel" aria-label="${esc(tr('Plan for: {name}', { name: c.name }))}" ${done ? 'disabled' : ''}>
          <option value="">${tr('Plan for…')}</option>
          ${CONFIG.planTerms.map((t) => `<option ${t === term ? 'selected' : ''}>${t}</option>`).join('')}
        </select>`}
        <small class="check ${check === 'OK' ? 'ok' : check ? 'bad' : ''}">${esc(tr(check))}</small>
      </div>
    </div>`;
  });
  $('#list').innerHTML = rows.join('') || `<p class="empty">${tr('No courses match.')}</p>`;
}

// ---------- semester plan summary ----------
function renderPlanSummary() {
  const rows = CONFIG.planTerms.map((term) => {
    const ids = Object.keys(state.plan).filter((id) => state.plan[id] === term && !state.done.includes(id));
    const credits = ids.reduce((t, id) => t + courseById[id].credits, 0);
    const checks = ids.map((id) => [id, Logic.planCheck(data, state, id, term)]);
    const problems = checks.filter(([, check]) => check !== 'OK').length;
    const names = checks.map(([id, check]) => {
      const ok = check === 'OK';
      return `<li class="${ok ? '' : 'bad'}">${esc(id)} ${esc(courseById[id].name)}${ok ? '' : ' - ' + esc(tr(check))}</li>`;
    }).join('');
    return `<div class="term"><h3>${term}</h3>
      <p>${tr('{n} course(s), {cp} credit points', { n: ids.length, cp: credits })}${problems ? `, <span class="bad">${tr('{n} problem(s)', { n: problems })}</span>` : ''}</p>
      <ul>${names}</ul></div>`;
  });
  $('#plan-summary').innerHTML = rows.join('');
}

// Completed courses: hidden on screen, shown only in the printed/PDF report.
function renderReport() {
  const list = data.courses.filter((c) => state.done.includes(c.id));
  $('#report-completed').innerHTML = `<h2>${tr('Completed courses ({n})', { n: list.length })}</h2>` +
    (list.length ? `<ul>${list.map((c) => `<li>${esc(c.id)} ${esc(c.name)} - ${tr('{n} cp', { n: c.credits })}</li>`).join('')}</ul>`
      : `<p>${tr('None yet.')}</p>`);
  $('#report-date').textContent = tr('Report date: {date}', { date: new Date().toLocaleDateString(I18N.locale) });
}

function renderAll() { renderProgress(); renderList(); renderPlanSummary(); renderReport(); }

// ---------- events (one listener per area, using event delegation) ----------
// Shift+click on a tick box applies the same state to every course between it and the last box clicked.
let lastTick = null;
let lastIds = [];            // rows shown when the last box was clicked (a ticked row may vanish from a filtered list)
$('#list').addEventListener('mousedown', (e) => { if (e.shiftKey && e.target.classList.contains('tick')) e.preventDefault(); });
$('#list').addEventListener('click', (e) => {
  if (!e.target.classList.contains('tick')) return;
  const id = e.target.closest('.course').dataset.id;
  if (e.shiftKey && lastTick) {
    const now = [...document.querySelectorAll('#list .course')].map((row) => row.dataset.id);
    const ids = lastIds.includes(lastTick) && lastIds.includes(id) ? lastIds : now;
    const from = ids.indexOf(lastTick), to = ids.indexOf(id);
    if (from >= 0 && to >= 0) {
      const range = ids.slice(Math.min(from, to), Math.max(from, to) + 1);
      if (e.target.checked) { state.done = [...new Set([...state.done, ...range])]; range.forEach((x) => delete state.plan[x]); }
      else state.done = state.done.filter((x) => !range.includes(x));
      lastTick = id; lastIds = ids.filter((x) => now.includes(x) || x === id);
      save(); renderAll();
      return;
    }
  }
  lastTick = id;
  lastIds = [...document.querySelectorAll('#list .course')].map((row) => row.dataset.id);
});

$('#list').addEventListener('change', (e) => {
  const id = e.target.closest('.course')?.dataset.id;
  if (!id) return;
  if (e.target.classList.contains('tick')) {
    state.done = e.target.checked ? [...new Set([...state.done, id])] : state.done.filter((x) => x !== id);
    if (e.target.checked) delete state.plan[id];          // finished courses need no plan
  } else if (e.target.classList.contains('roleSel')) {
    if (e.target.value) state.roles[id] = e.target.value; else delete state.roles[id];
  } else if (e.target.classList.contains('planSel')) {
    if (e.target.value) state.plan[id] = e.target.value; else delete state.plan[id];
  }
  save(); renderAll();
});

$('#progress').addEventListener('change', (e) => {
  if (e.target.id === 'path') {                          // a new path starts with automatic roles
    state.path = e.target.value; state.pathGroups = []; state.roles = {};
    save(); renderAll(); return;
  }
  if (e.target.classList.contains('pathgroup')) {
    state.pathGroups = [...document.querySelectorAll('.pathgroup')].map((sel) => sel.value);
    state.roles = {};
    save(); renderAll(); return;
  }
  if (e.target.id !== 'uni') return;
  state.uni = clampUni(e.target.value);
  save(); renderAll();
});

window.addEventListener('pagehide', save);
// another tab (e.g. My transcript) changed the saved progress: show it here too
window.addEventListener('storage', (e) => { if (e.key === STORAGE_KEY) { state = loadState(); $('#name').value = state.name; renderAll(); } });     // everything is saved on each change; this is a last safety net
$('#name').addEventListener('input', (e) => { state.name = e.target.value.slice(0, 80); save(); });
$('#print').addEventListener('click', () => { renderReport(); window.print(); });

$('#filter').addEventListener('change', renderList);
$('#search').addEventListener('input', renderList);

$('#export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `my-course-progress-${data.code}.json` });
  a.click();
  URL.revokeObjectURL(a.href);
});

$('#import').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try { state = clean(JSON.parse(reader.result)); $('#name').value = state.name; save(); renderAll(); }
    catch (err) { alert(tr('That file is not a valid progress file.')); }
  };
  reader.readAsText(file);
  e.target.value = '';
});

$('#reset').addEventListener('click', () => {
  if (!restartPlanner()) return;
  state = emptyState(); $('#name').value = ''; renderAll();
});

// ---------- start ----------
// Side panes stick just below the fixed student bar, whose height changes when it wraps.
new ResizeObserver(() => document.documentElement.style.setProperty('--bar-h', $('#student').offsetHeight + 'px'))
  .observe($('#student'));
$('#program').textContent = data.code;          // red badge beside the page title; the full name shows on hover
$('#program').title = tr(data.program);
$('#name').value = state.name;
$('#filter').innerHTML = optionsHtml(filterOptions());
// My transcript links here with #find=CODE: show that course in the list
const find = decodeURIComponent((location.hash.match(/^#find=([A-Za-z0-9]+)$/) || [])[1] || '');
if (find && courseById[find]) $('#search').value = find;
renderAll();
if (find && courseById[find]) document.querySelector(`#list .course[data-id="${find}"]`)?.scrollIntoView({ block: 'center' });
