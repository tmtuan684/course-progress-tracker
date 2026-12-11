// transcript.js (page) - My transcript: load the Academic History Report PDF, show it as a list, and tick passed courses.
// Ticks are the same saved progress as My progress (state.done), so both pages always agree.
// Parsing: shared/js/pdf-text.js (PDF text) and shared/js/transcript.js (rows). Nothing leaves the browser.

let state = loadState();
const save = () => saveState(syncUni(state));
const PLACEHOLDERS = data.courses.filter((c) => c.uni).map((c) => c.id);   // University elective 1..n
let found = [];                                                             // students in the file just read, until one is chosen
let fileBytes = null;                                                       // the PDF just read, kept until a student is chosen
let pdfBlob = null;                                                         // the loaded PDF, to show it next to the list
let showPdf = false;

// The program course a transcript code stands for: same code, its Hanoi code, or an equivalent listed in the data.
function programCourse(code) {
  return data.courses.find((c) => !c.uni && (c.id === code || c.hn === code || (data.equiv[c.id] || []).includes(code))) || null;
}
// No matching code, but a program course has a similar name (e.g. an older version): the student decides on My progress.
const lookAlikes = (row) => (programCourse(row.code) ? [] : Transcript.similar(row.title, data.courses.filter((c) => !c.uni)));
const isDone = (id) => state.done.includes(id);
function ticked(row) {
  const c = programCourse(row.code);
  if (c) return isDone(c.id);
  const place = state.transcript.uniFor[row.code];
  return !!place && isDone(place);
}

// ---------- drawing ----------
const STATUS_LABEL = { passed: 'Passed', credit: 'Credit transfer', failed: 'Failed', withdrawn: 'Withdrawn', enrolled: 'Enrolled', other: 'No result' };
const message = (text, kind = '') => {
  const m = $('#message');
  m.hidden = !text; m.textContent = text || ''; m.className = 'tr-message ' + kind;
};

function roleCell(row, c) {
  if (c) {
    const kind = c.required ? `<span class="chip">${tr('core')}</span>` : `<span class="chip">${tr('elective')}</span>`;
    const same = c.id === row.code ? '' : ` <small class="muted">(${esc(c.id)})</small>`;
    return `${esc(c.name)}${same} ${kind}`;
  }
  const like = lookAlikes(row);
  if (like.length && !Transcript.completed(row))   // failed, withdrawn or current: nothing to tick, just say what it looks like
    return `<span class="muted">${tr('Not in this program')} (${tr('similar to {list}', { list: like.map((x) => esc(x.id)).join(', ') })})</span>`;
  if (like.length) {
    return `<div class="tr-check"><strong>${tr('Check by hand')}</strong> ${tr('Different code, similar name:')}
      ${like.map((x) => `<a href="progress.html#find=${encodeURIComponent(x.id)}" title="${esc(tr('Find it on My progress'))}"><b>${esc(x.id)}</b> ${esc(x.name)}</a>`).join(', ')}.
      ${tr('It is not ticked for you: if it counts as one of these, tick that course yourself on My progress (ask your Program Manager if unsure).')}</div>`;
  }
  if (!Transcript.completed(row) || !PLACEHOLDERS.length) return `<span class="muted">${tr('Not in this program')}</span>`;
  const place = state.transcript.uniFor[row.code];
  return `<span class="muted">${tr('Not in this program')}.</span> ${place && isDone(place)
    ? tr('Counted as {name}.', { name: esc(courseById[place].name) })
    : tr('Tick to count it as a university elective.')}`;
}

function render() {
  const box = $('#transcript');
  const t = state.transcript;
  if (!t) { box.innerHTML = ''; renderPdf(); return; }
  const rows = t.rows;
  const counts = {};
  rows.forEach((r) => { counts[r.status] = (counts[r.status] || 0) + 1; });
  const passedInProgram = rows.filter((r) => Transcript.completed(r) && programCourse(r.code));
  const waiting = passedInProgram.filter((r) => !ticked(r)).length;
  const otherPlan = t.plan && t.plan !== data.code;
  const byHand = rows.filter((r) => Transcript.completed(r) && lookAlikes(r).length).length;
  box.innerHTML = `
    <div class="card tr-summary">
      <div class="tr-who">
        <h2>${esc(Transcript.displayName(t.name) || tr('Transcript'))} <small class="muted">${esc(t.id)}</small></h2>
        <p>${esc(t.plan || t.program)}${t.specialisations.length ? ' · ' + t.specialisations.map(esc).join(', ') : ''}</p>
        ${otherPlan ? `<p class="warn">${tr('This transcript is for {plan}, but you are planning {code}.', { plan: esc(t.plan), code: esc(data.code) })}
          ${PROGRAMS[t.plan] ? `<a href="transcript.html?program=${encodeURIComponent(t.plan)}">${tr('Switch to {plan}', { plan: esc(t.plan) })}</a>` : ''}</p>` : ''}
      </div>
      <ul class="tr-counts">${Object.keys(STATUS_LABEL).filter((k) => counts[k]).map((k) =>
        `<li class="g-${k}"><strong>${counts[k]}</strong> ${esc(tr(STATUS_LABEL[k]))}</li>`).join('')}</ul>
      <div class="tr-actions">
        <button type="button" id="tickAll" ${waiting ? '' : 'disabled'}>${tr('Tick all passed courses of this program')}${waiting ? ` (${waiting})` : ''}</button>
        ${storedPdf() ? `<button type="button" id="viewPdf" aria-pressed="${showPdf}">${tr(showPdf ? 'Hide PDF' : 'View PDF')}</button>` : ''}
        <a class="button" href="progress.html">${tr('Open My progress')}</a>
        <button type="button" id="remove" class="danger">${tr('Remove transcript')}</button>
      </div>
      ${byHand ? `<p class="tr-note">${tr('{n} passed course(s) have a different code but a name like a course of this program. They are not ticked for you: check them in the list below and tick the right course yourself on My progress.', { n: byHand })}</p>` : ''}
      <p class="hint">${tr('Only passed courses (HD, DI, CR, PA) and credit transfers (EX) can be ticked. Failed (NN), withdrawn (WDR) and current courses cannot.')}</p>
    </div>
    <div class="card tr-table-card">
      <div class="table-wrap"><table id="trTable">
        <thead><tr><th class="tick-col" scope="col"><span class="sr-only">${tr('Completed')}</span>✓</th><th>${tr('Term')}</th><th>${tr('Code')}</th>
          <th>${tr('Course title')}</th><th>${tr('Mark')}</th><th>${tr('Grade')}</th><th>${tr('Credit points')}</th><th>${tr('In this program')}</th></tr></thead>
        <tbody>${rows.map((r, i) => {
          const c = programCourse(r.code);
          const can = Transcript.completed(r) && (c || (PLACEHOLDERS.length && !lookAlikes(r).length));
          const on = can && ticked(r);
          return `<tr class="st-${r.status} ${on ? 'on' : ''} ${Transcript.completed(r) && lookAlikes(r).length ? 'by-hand' : ''}" data-i="${i}">
            <td class="tick-col">${can ? `<input type="checkbox" class="trTick" ${on ? 'checked' : ''} aria-label="${esc(tr('Completed: {name}', { name: r.title || r.code }))}">` : ''}</td>
            <td class="nowrap">${esc(r.term)}</td><td><strong>${esc(r.code)}</strong></td><td>${esc(r.title)}${r.transfer ? ` <span class="chip muted">${tr('transfer')}</span>` : ''}</td>
            <td>${esc(r.mark)}</td>
            <td><span class="grade g-${r.status}" title="${esc(tr(STATUS_LABEL[r.status]))}">${esc(r.grade || tr('Enrolled'))}</span></td>
            <td>${esc(r.units)}</td><td class="tr-role">${roleCell(r, c)}</td></tr>`;
        }).join('')}</tbody>
      </table></div>
    </div>`;
  renderPdf();
}

// ---------- the PDF itself, to check the list against it ----------
function storedPdf() {
  if (pdfBlob) return pdfBlob;
  try {
    const url = localStorage.getItem(PDF_KEY);
    if (!url || !url.startsWith('data:application/pdf;base64,')) return null;
    const bin = atob(url.slice(url.indexOf(',') + 1)), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    pdfBlob = new Blob([bytes], { type: 'application/pdf' });
  } catch (e) { pdfBlob = null; }
  return pdfBlob;
}
function keepPdf(bytes) {
  pdfBlob = new Blob([bytes], { type: 'application/pdf' });
  try {
    let bin = '';
    const u = new Uint8Array(bytes);
    for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    localStorage.setItem(PDF_KEY, 'data:application/pdf;base64,' + btoa(bin));
  } catch (e) { try { localStorage.removeItem(PDF_KEY); } catch (e2) { /* nothing */ } }   // too big: viewable until the page is closed
}
function dropPdf() { pdfBlob = null; showPdf = false; try { localStorage.removeItem(PDF_KEY); } catch (e) { /* nothing */ } }
let pdfUrl = null;
function renderPdf() {
  const pane = $('#pdfPane'), blob = state.transcript && showPdf ? storedPdf() : null;
  document.querySelector('.tr-layout').classList.toggle('with-pdf', !!blob);
  pane.hidden = !blob;
  if (!blob) { pane.innerHTML = ''; if (pdfUrl) { URL.revokeObjectURL(pdfUrl); pdfUrl = null; } return; }
  if (pane.dataset.for === String(state.transcript.at) && pane.innerHTML) return;   // already showing: keep its scroll and zoom
  if (pdfUrl) URL.revokeObjectURL(pdfUrl);
  pdfUrl = URL.createObjectURL(blob);
  const pages = state.transcript.pages || [], first = pages[0] || 1;
  const where = pages.length ? tr(pages.length > 1 ? 'Pages {a}–{b} of the file' : 'Page {a} of the file', { a: pages[0], b: pages[pages.length - 1] }) : '';
  pane.dataset.for = String(state.transcript.at);
  pane.innerHTML = `<div class="tr-pdf-head"><strong>${tr('Your transcript PDF')}</strong> <span class="muted">${esc(where)}</span>
      <a href="${pdfUrl}#page=${first}" target="_blank" rel="noopener">${tr('Open in a new tab')}</a>
      <button type="button" id="closePdf" class="link">${tr('Close')}</button></div>
    <iframe src="${pdfUrl}#page=${first}&navpanes=0&view=FitH" title="${esc(tr('Your transcript PDF'))}"></iframe>
    <p class="hint">${tr('Check that the list matches your PDF. If a course is missing or wrong, tick it yourself on My progress.')}</p>`;
}

function renderStudents() {
  const box = $('#students');
  if (found.length < 2) { box.innerHTML = ''; return; }
  box.innerHTML = `<p>${tr('This file has {n} transcripts. Choose yours:', { n: found.length })}</p>
    <ul class="tr-students">${found.map((s, i) => `<li><button type="button" data-i="${i}">${esc(Transcript.displayName(s.name))} <small>${esc(s.id)} · ${esc(s.plan || s.program)} · ${tr('{n} courses', { n: s.rows.length })}</small></button></li>`).join('')}</ul>`;
}

// ---------- loading a file ----------
function useStudent(s) {
  state.transcript = cleanTranscript({ ...s, uniFor: {}, at: Date.now() });
  if (!state.name && s.name) state.name = Transcript.displayName(s.name).slice(0, 80);
  found = [];
  if (fileBytes) { keepPdf(fileBytes); fileBytes = null; }
  showPdf = !!storedPdf() && matchMedia('(min-width: 1100px)').matches;   // side by side on a wide screen
  delete $('#pdfPane').dataset.for;
  save(); renderStudents(); render();
  const n = s.rows.filter((r) => Transcript.completed(r)).length;
  message(tr('Transcript loaded: {n} courses, {p} passed or credited. Tick the ones to count, or use "Tick all passed courses".', { n: s.rows.length, p: n }), 'ok');
}

async function readFile(file) {
  if (!file) return;
  message(tr('Reading {name}…', { name: file.name }));
  try {
    const bytes = await file.arrayBuffer();
    const pages = await PdfText.lines(bytes.slice(0));
    const students = Transcript.parse(pages).filter((s) => s.rows.length);
    if (!students.length) { message(tr('No course results were found in this file. Use the Academic History Report PDF.'), 'error'); return; }
    if (state.transcript && !confirm(tr('Replace the transcript loaded before? Courses already ticked stay ticked.'))) { message(''); return; }
    fileBytes = bytes;
    if (students.length === 1) { useStudent(students[0]); return; }
    found = students; message(''); renderStudents();
  } catch (e) {
    message(tr('This file could not be read. Use the Academic History Report PDF.'), 'error');
  }
}

// ---------- events ----------
$('#file').addEventListener('change', (e) => { readFile(e.target.files[0]); e.target.value = ''; });
const drop = $('#drop');
['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', (e) => readFile(e.dataTransfer.files[0]));
$('#students').addEventListener('click', (e) => { const b = e.target.closest('button[data-i]'); if (b) useStudent(found[Number(b.dataset.i)]); });

function setTick(row, on) {
  const c = programCourse(row.code);
  if (c) {
    state.done = on ? [...new Set([...state.done, c.id])] : state.done.filter((x) => x !== c.id);
    if (on) delete state.plan[c.id];
    return true;
  }
  const map = state.transcript.uniFor;
  if (!on) { if (map[row.code]) state.done = state.done.filter((x) => x !== map[row.code]); delete map[row.code]; return true; }
  const used = new Set(Object.values(map).filter((id) => id !== map[row.code]));
  const place = PLACEHOLDERS.find((id) => !isDone(id) && !used.has(id));
  if (!place) { alert(tr('All university elective places are already ticked on My progress.')); return false; }
  map[row.code] = place; state.done.push(place);
  return true;
}

$('#transcript').addEventListener('change', (e) => {
  if (!e.target.classList.contains('trTick')) return;
  const row = state.transcript.rows[Number(e.target.closest('tr').dataset.i)];
  setTick(row, e.target.checked);
  save(); render();
});
$('#pdfPane').addEventListener('click', (e) => { if (e.target.id === 'closePdf') { showPdf = false; render(); } });
$('#transcript').addEventListener('click', (e) => {
  if (e.target.id === 'viewPdf' || e.target.id === 'closePdf') {
    showPdf = e.target.id === 'viewPdf' && !showPdf; render();
    if (showPdf) $('#pdfPane').scrollIntoView({ block: 'nearest' });
  } else if (e.target.id === 'tickAll') {
    state.transcript.rows.filter((r) => Transcript.completed(r) && programCourse(r.code) && !ticked(r)).forEach((r) => setTick(r, true));
    save(); render();
  } else if (e.target.id === 'remove') {
    if (!confirm(tr('Remove the transcript from this browser? Ticked courses stay ticked on My progress.'))) return;
    delete state.transcript; dropPdf(); save(); message(''); render();
  }
});
// another tab (e.g. My progress) changed the saved progress: show it here too
window.addEventListener('storage', (e) => { if (e.key === STORAGE_KEY) { state = loadState(); render(); } else if (e.key === PDF_KEY) { pdfBlob = null; delete $('#pdfPane').dataset.for; render(); } });

// ---------- start ----------
$('#program').textContent = data.code;
$('#program').title = tr(data.program);
render();
