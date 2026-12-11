// programs.js - the first page: the student chooses a program, then the other pages follow it.
const PROGRAM_KEY = 'course-planner.program';          // same key as ui.js
const PROGRAMS = window.PROGRAMS || {};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const storageKey = (p) => (p.code === 'BP162VI23' ? 'course-planner.v1' : 'course-planner.v1.' + p.code);
const SESSION_KEY = 'course-planner.session';          // same key as ui.js
// Programs that were renamed: progress saved under the old code moves to the new one (once), and a remembered choice follows.
// Every visit starts here (ui.js sends a new session to this page), so this is the one place that needs it.
const RENAMED = { BP094: 'BP094VRI' };
try {
  Object.entries(RENAMED).forEach(([from, to]) => {
    ['', '.at'].forEach((suffix) => {
      const old = localStorage.getItem('course-planner.v1.' + from + suffix);
      if (old !== null && localStorage.getItem('course-planner.v1.' + to + suffix) === null) localStorage.setItem('course-planner.v1.' + to + suffix, old);
      localStorage.removeItem('course-planner.v1.' + from + suffix);
    });
    if (localStorage.getItem(PROGRAM_KEY) === from) localStorage.setItem(PROGRAM_KEY, to);
  });
} catch (e) { /* storage unavailable */ }
let current = null;
try { current = localStorage.getItem(PROGRAM_KEY); } catch (e) { /* none */ }

const startSession = () => { try { sessionStorage.setItem(SESSION_KEY, '1'); } catch (e) { /* ignore */ } };
const savedAt = (p) => { try { return Number(localStorage.getItem(storageKey(p) + '.at')) || 0; } catch (e) { return 0; } };

function saved(p) {                                     // how many courses this student has ticked in that program
  try { const s = JSON.parse(localStorage.getItem(storageKey(p))); return s && Array.isArray(s.done) ? s.done.length : 0; } catch (e) { return 0; }
}

const others = (p) => Object.values(PROGRAMS).filter((q) => q.code !== p.code && saved(q) > 0);

function card(p) {
  const done = saved(p);
  const isCurrent = p.code === current;
  // Always the same 5 parts, so a subgrid lines them up across the cards in a row (an empty part keeps its row).
  return `<article class="card program ${isCurrent ? 'current' : ''}">
    <h4>${esc(p.code)}</h4>
    <p class="program-title"><strong>${esc(tr(p.title.replace(/ \(.*\)$/, '')))}</strong></p>
    <p class="hint program-summary">${esc(tr(p.summary || ''))}</p>
    <div class="program-go">
      ${done ? `<p class="hint">${tr('{n} course(s) ticked so far.', { n: `<strong>${done}</strong>` })}</p>` : ''}
      <button class="choose" data-code="${esc(p.code)}">${done || isCurrent ? tr('Continue with this program') : tr('Choose this program')}</button>
    </div>
    <div class="program-copy">${others(p).length ? `<details class="copy"><summary>${tr('Copy my progress from another program')}</summary>
      <select aria-label="${tr('Copy progress from')}">${others(p).map((q) => `<option value="${esc(q.code)}">${esc(q.code)} (${tr('{n} ticked', { n: saved(q) })})</option>`).join('')}</select>
      <button class="copy-btn" data-to="${esc(p.code)}">${tr('Copy courses')}</button></details>` : ''}</div>
  </article>`;
}

// Cards grouped by the first five characters of the code (BP162VI23 and BP162OPVI are both BP162), in this order;
// a program family not listed here follows, in data order. The heading names the family and its degree.
const FAMILY_ORDER = ['BP162', 'BH120', 'BP094'];
const families = new Map(FAMILY_ORDER.map((f) => [f, []]));
Object.values(PROGRAMS).forEach((p) => {
  const f = p.code.slice(0, 5);
  if (!families.has(f)) families.set(f, []);
  families.get(f).push(p);
});
const degree = (p) => p.title.replace(/ \([A-Z]{2}\d{3}\w*\)$/, '').replace(/\)\(/g, ') (');   // full degree name, without the plan code
document.querySelector('#programs').innerHTML = [...families].filter(([, list]) => list.length).map(([f, list]) =>
  `<section class="program-family" aria-labelledby="fam-${esc(f)}">
    <h3 id="fam-${esc(f)}" class="family-title"><span class="family-code">${esc(f)}</span> ${esc(tr(degree(list[0])))}</h3>
    <div class="program-grid">${list.map(card).join('')}</div>
  </section>`).join('');

document.querySelector('#programs').addEventListener('click', (e) => {
  const b = e.target.closest('.choose');
  if (!b) return;
  startSession();
  try { localStorage.setItem(PROGRAM_KEY, b.dataset.code); } catch (err) { /* then ?program= below still works */ }
  location.href = 'progress.html?program=' + encodeURIComponent(b.dataset.code);
});

// Copy completed courses from one program to another (a new edition, say). A course with the same code matches
// automatically; others match through data/equivalences.csv. Anything without a match is listed, never dropped silently.
function copyProgress(fromCode, toCode) {
  const from = PROGRAMS[fromCode], to = PROGRAMS[toCode];
  let src;
  try { src = JSON.parse(localStorage.getItem(storageKey(from))); } catch (e) { src = null; }
  if (!src || !Array.isArray(src.done)) return alert(tr('Nothing to copy from {code}.', { code: fromCode }));
  const toIds = new Set(to.courses.map((c) => c.id));
  const nameOf = (id) => (from.courses.find((c) => c.id === id) || { name: '' }).name;
  const rows = (window.EQUIVALENCES || []).filter((r) => r.from_program === fromCode && r.to_program === toCode);
  const gain = new Set(), lost = [];
  src.done.forEach((id) => {
    const alt = rows.filter((r) => r.from_code === id && toIds.has(r.to_code)).map((r) => r.to_code);
    if (toIds.has(id)) gain.add(id);
    else if (alt.length) alt.forEach((a) => gain.add(a));
    else lost.push(id);
  });
  let cur = null;
  try { cur = JSON.parse(localStorage.getItem(storageKey(to))); } catch (e) { cur = null; }
  const merged = { ...(cur || {}), done: [...new Set([...((cur && cur.done) || []), ...gain])],
    uni: 0,                                        // recomputed from the ticked University elective courses
    name: (cur && cur.name) || src.name || '' };
  const msg = tr('Copy {n} course(s) from {from} to {to}?', { n: gain.size, from: fromCode, to: toCode }) +
    (lost.length ? '\n\n' + tr('No matching course in {to} for:', { to: toCode }) + '\n' + lost.map((id) => `${id} ${nameOf(id)}`).join('\n') : '');
  if (!confirm(msg)) return;
  try { localStorage.setItem(storageKey(to), JSON.stringify(merged)); } catch (e) { return alert(tr('Could not save in this browser.')); }
  location.reload();
}
document.querySelector('#programs').addEventListener('click', (e) => {
  const b = e.target.closest('.copy-btn');
  if (b) copyProgress(b.closest('.copy').querySelector('select').value, b.dataset.to);
});

// On a new browser session with saved progress, ask whether to continue or start fresh.
function savedName(p) { try { return (JSON.parse(localStorage.getItem(storageKey(p))) || {}).name || ''; } catch (e) { return ''; } }
const withData = Object.values(PROGRAMS).filter((p) => saved(p) > 0 || savedAt(p) > 0);
let asked = false;
try { asked = sessionStorage.getItem(SESSION_KEY) === '1'; } catch (e) { asked = true; }
const welcome = document.querySelector('#welcome');
if (withData.length && !asked && welcome && typeof welcome.showModal === 'function') {
  document.querySelector('#welcome-list').innerHTML = withData.map((p) => {
    const when = savedAt(p) ? tr(', last saved {when}', { when: new Date(savedAt(p)).toLocaleString(I18N.locale) }) : '';
    const who = savedName(p) ? esc(savedName(p)) + ': ' : '';
    return `<li>${who}<strong>${esc(p.code)}</strong>, ${tr('{n} course(s) ticked', { n: saved(p) })}${when}</li>`;
  }).join('');
  welcome.showModal();
  document.querySelector('#welcome-continue').addEventListener('click', () => { startSession(); welcome.close(); });
  document.querySelector('#welcome-fresh').addEventListener('click', () => {
    if (!confirm(tr('Erase all saved progress in this browser and start fresh?'))) return;
    try {
      Object.values(PROGRAMS).forEach((p) => { localStorage.removeItem(storageKey(p)); localStorage.removeItem(storageKey(p) + '.at'); localStorage.removeItem(storageKey(p) + '.pdf'); });
      localStorage.removeItem(PROGRAM_KEY); localStorage.removeItem('course-planner.pool-folded');
    } catch (e) { /* nothing to erase */ }
    startSession(); location.reload();
  });
} else if (!asked && !withData.length) { /* nothing saved: a fresh start already */ }
