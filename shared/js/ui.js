// ui.js - shared by all three pages: DOM helpers, course chips and filters, and the saved progress.
// Load it after the data/ files and logic.js, and before the page's own script.
// The student picks a program on programs.html; the choice is remembered in this browser.
const PROGRAM_KEY = 'course-planner.program';
const PROGRAMS = window.PROGRAMS || {};
(function pickProgram() {
  const asked = new URLSearchParams(location.search).get('program');
  if (asked && PROGRAMS[asked]) { try { localStorage.setItem(PROGRAM_KEY, asked); } catch (e) { /* ignore */ } }
})();
// A new browser session (tab opened fresh) always begins on the program chooser, which offers to continue or start fresh.
const SESSION_KEY = 'course-planner.session';
const sessionStarted = () => { try { return sessionStorage.getItem(SESSION_KEY) === '1'; } catch (e) { return true; } };
if (new URLSearchParams(location.search).get('program') && PROGRAMS[new URLSearchParams(location.search).get('program')]) {
  try { sessionStorage.setItem(SESSION_KEY, '1'); } catch (e) { /* ignore */ }
}
if (!sessionStarted()) { location.replace('programs.html'); throw new Error('Session not started'); }
const programCode = (() => { try { return localStorage.getItem(PROGRAM_KEY); } catch (e) { return null; } })();
const data = PROGRAMS[programCode];
if (!data) { location.replace('programs.html'); throw new Error('No program chosen yet'); }
data.labels = data.labels || { core: 'Core', electives: 'Electives', options: 'Options completed', uni: 'University electives completed' };
// program wording shown on the pages (course and group names stay in English)
const L = (k) => tr(data.labels[k]);
const SEMESTERS = Array.isArray(data.sequence) ? data.sequence.length : CONFIG.semesters;
const SLOT_COUNT = Array.isArray(data.sequence) ? data.sequence.reduce((n, s) => n + s.open, 0) : CONFIG.slots;
const PROGRAM_CREDITS = data.programCredits || CONFIG.programCredits;
const courseById = Logic.byId(data);
// Interchangeable courses inside this program (same-program rows of data/equivalences.csv).
data.equiv = {};
(window.EQUIVALENCES || []).forEach((r) => {
  if (r.from_program === data.code && r.to_program === data.code && courseById[r.to_code] && r.from_code !== r.to_code)
    (data.equiv[r.to_code] = data.equiv[r.to_code] || []).push(r.from_code);
});
const groupById = Object.fromEntries(data.groups.map((g) => [g.id, g]));

// ---------- small helpers ----------
const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const groupLabel = (g) => `${tr(g.type)}: ${g.name}`;
const optionsHtml = (pairs) => pairs.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('');

// ---------- course chips and filters ----------
const LIST_NAMES = Object.fromEntries(Object.entries({ it: 'IT / Advanced IT option', general: 'General option', tech: 'Technical option',
  progopt: 'Program option (Year Two)', uni: 'University elective' }).map(([k, v]) => [k, tr(v)]));
const groupChips = (c, sep = '') => [
  ...c.groups.map((id) => `<span class="chip ${groupById[id].type.toLowerCase()}">${esc(groupLabel(groupById[id]))}</span>`),
  ...(c.lists || []).map((l) => `<span class="chip option">${esc(LIST_NAMES[l] || l)}</span>`)].join(sep);
const hasLists = data.courses.some((c) => (c.lists || []).length);
const listFilterPairs = () => (hasLists ? Object.entries(LIST_NAMES).filter(([k]) => data.courses.some((c) => (c.lists || []).includes(k)))
  .map(([k, v]) => ['list:' + k, v]) : []);
const filterList = (filter) => (filter.startsWith('list:') ? filter.slice(5) : null);   // list key, or null
const groupFilterPairs = () => data.groups.map((g) => ['group:' + g.id, groupLabel(g)]);
const filterGroup = (filter) => (filter.startsWith('group:') ? filter.slice(6) : null);   // group id, or null
const textMatch = (c, q) => !q || (c.id + ' ' + (c.hn || '') + ' ' + c.name).toLowerCase().includes(q);   // the Hanoi code finds a course too

// ---------- saved progress (localStorage, one entry shared by all pages) ----------
const STORAGE_KEY = data.code === 'BP162VI23' ? 'course-planner.v1' : 'course-planner.v1.' + data.code;   // one entry per program
const PDF_KEY = STORAGE_KEY + '.pdf';                 // the transcript PDF loaded on My transcript (a data: URL), to view it again
const FOLD_KEY = 'course-planner.pool-folded';         // course picker folded on the sequence page
const clampUni = (v) => Math.max(0, Math.min(data.maxUni || CONFIG.maxUni, Math.floor(Number(v) || 0)));
const emptyState = () => ({ done: [], uni: 0, plan: {}, name: '', start: '', breaks: [], major: '', minors: [], path: '', pathGroups: [], roles: {},
  slots: Array(SLOT_COUNT).fill('') });

// University electives are placeholder courses (University elective 1..4); the count the rules use is how many are ticked.
function syncUni(s) { s.uni = data.courses.filter((c) => c.uni && s.done.includes(c.id)).length; return s; }

// The transcript loaded on My transcript (one student), and which university elective place each course outside
// the program fills. Text only, cut to sensible lengths.
const TRANSCRIPT_STATUS = ['passed', 'credit', 'failed', 'withdrawn', 'enrolled', 'other'];
function cleanTranscript(t) {
  if (!t || typeof t !== 'object' || !Array.isArray(t.rows)) return null;
  const txt = (v, n = 80) => String(v == null ? '' : v).slice(0, n);
  const rows = t.rows.slice(0, 400).filter((r) => r && /^[A-Z]{3,4}\d{4}$/.test(r.code)).map((r) => ({
    term: txt(r.term, 20), code: r.code, title: txt(r.title), mark: txt(r.mark, 8), grade: txt(r.grade, 6), units: txt(r.units, 8),
    date: txt(r.date, 12), transfer: !!r.transfer, status: TRANSCRIPT_STATUS.includes(r.status) ? r.status : 'other' }));
  const uniFor = {};
  if (t.uniFor && typeof t.uniFor === 'object')
    for (const [code, id] of Object.entries(t.uniFor)) if (rows.some((r) => r.code === code) && courseById[id] && courseById[id].uni) uniFor[code] = id;
  return { id: txt(t.id, 20), name: txt(t.name), program: txt(t.program), plan: txt(t.plan, 20),
    specialisations: Array.isArray(t.specialisations) ? t.specialisations.slice(0, 6).map((x) => txt(x)) : [], rows, uniFor, at: Number(t.at) || 0,
    pages: Array.isArray(t.pages) ? t.pages.map(Number).filter((n) => n >= 1 && n <= 999).slice(0, 50) : [] };
}

// Never trust saved/imported data: keep only known course ids and sensible values.
function clean(s) {
  const out = emptyState();
  if (Array.isArray(s.done)) out.done = [...new Set(s.done.filter((id) => courseById[id]))];
  out.uni = clampUni(s.uni);
  const placeholders = data.courses.filter((c) => c.uni).map((c) => c.id);   // older saves kept a typed number: tick that many
  for (const id of placeholders) { if (out.uni > data.courses.filter((c) => c.uni && out.done.includes(c.id)).length && !out.done.includes(id)) out.done.push(id); }
  out.name = String(s.name || '').slice(0, 80);
  // study path chosen on My progress, the groups it uses, and the student's own role for a course
  if (Logic.pathDefs(data).some((p) => p.id === s.path)) out.path = s.path;
  if (Array.isArray(s.pathGroups)) out.pathGroups = s.pathGroups.filter((id) => groupById[id]).slice(0, 2);
  if (s.roles && typeof s.roles === 'object') {
    const ok = Logic.validRoles(data);
    for (const [id, r] of Object.entries(s.roles)) if (courseById[id] && ok.has(r)) out.roles[id] = r;
  }
  out.start = Logic.isTerm(s.start) ? s.start : '';
  out.major = groupById[s.major] && groupById[s.major].type === 'Major' ? s.major : '';
  if (Array.isArray(s.minors)) out.minors = s.minors.filter((id) => groupById[id] && groupById[id].type === 'Minor').slice(0, 2);
  // slot values: '' = follow the suggestion, 'none' = left empty on purpose, 'UNI' = university elective, or a course id
  if (Array.isArray(s.slots)) s.slots.slice(0, SLOT_COUNT).forEach((v, i) => {
    if (v === 'none' || v === 'UNI' || (courseById[v] && !courseById[v].required)) out.slots[i] = v;
  });
  if (Array.isArray(s.breaks))
    out.breaks = [...new Set(s.breaks.map(Number).filter((n) => n >= 2 && n <= SEMESTERS))].sort((x, y) => x - y);
  if (s.plan && typeof s.plan === 'object')
    for (const [id, term] of Object.entries(s.plan))
      if (courseById[id] && CONFIG.planTerms.includes(term)) out.plan[id] = term;
  const t = cleanTranscript(s.transcript);
  if (t) out.transcript = t;
  return syncUni(out);
}
function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return saved ? clean(saved) : emptyState();
  } catch (e) {
    return emptyState();
  }
}
function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    localStorage.setItem(STORAGE_KEY + '.at', String(Date.now()));          // shown on the chooser as "last saved"
  } catch (e) { /* private mode: just don't save */ }
}
// Ask, then clear everything this site saved. Returns false if the student cancels.
function restartPlanner() {
  if (!confirm(tr('Restart the study plan? This clears your ticked courses, plans, name, starting term, breaks, major/minors and chosen courses.'))) return false;
  try { localStorage.removeItem(STORAGE_KEY); localStorage.removeItem(STORAGE_KEY + '.at'); localStorage.removeItem(PDF_KEY); localStorage.removeItem(FOLD_KEY); } catch (e) { /* nothing to clear */ }
  return true;
}
