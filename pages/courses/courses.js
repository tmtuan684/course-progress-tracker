// courses.js - read-only table of all courses and the terms they are offered.
const HANDBOOK_URL = data.handbookUrl;

const OFFERING_CELL = {
  yes: `<td class="off yes">${tr('Offered')}</td>`,
  cancelled: `<td class="off cancelled">${tr('Cancelled')}</td>`,
  no: `<td class="off no">${tr('Not offered')}</td>`,
  none: `<td class="off none" title="${tr('Not in the schedule')}">–</td>`,
  unscheduled: `<td class="off none" title="${tr('No schedule yet')}">?</td>`,   // other schools' courses: that year is not in the schedule file
};
const offeringCell = (c, term) => (c.uni ? `<td class="off none" title="${tr('Offered by other schools')}">${tr('varies')}</td>` : OFFERING_CELL[Logic.offering(data, c.id, term)]);

// Prerequisite cell: codes in the handbook text are shown with the course name.
function prereqCell(c) {
  const p = c.prereq;
  if (!p) return `<td class="prereq none">${tr('Check the {link}', { link: '<a href="' + HANDBOOK_URL + '" target="_blank" rel="noopener">' + tr('RMIT Course Handbook') + '</a>' })}</td>`;
  const note = p.note ? ` title="${esc(tr(p.note))}"` : '';
  if (!p.text) return `<td class="prereq"${note}>${tr('None listed')} <small>(${esc(tr(p.source))})</small></td>`;
  const html = esc(tr(p.text)).replace(/[A-Z]{4}\d{4}/g, (code) => {
    const r = courseById[code];
    return r ? `<strong>${code}</strong> ${esc(r.name)}` : code;
  });
  const flag = /confirm/i.test(p.note) ? ' <span class="chip muted" title="' + esc(tr(p.note)) + '">' + tr('to confirm') + '</span>' : '';
  return `<td class="prereq"${note}>${html} <small>(${esc(tr(p.source))})</small>${flag}</td>`;
}

function matches(c, filter, offered, q) {
  if (!textMatch(c, q)) return false;
  if (filter === 'required' && !c.required) return false;
  if (filter === 'elective' && c.required) return false;
  const l = filterList(filter);
  if (l && !(c.lists || []).includes(l)) return false;
  const g = filterGroup(filter);
  if (g && !c.groups.includes(g)) return false;
  if (offered !== 'any' && !Logic.offeredIn(data, c.id, offered)) return false;
  return true;
}

function render() {
  const q = $('#search').value.trim().toLowerCase();
  const list = data.courses.filter((c) => matches(c, $('#filter').value, $('#offered').value, q));
  const head = `<thead><tr><th>${tr('Code')}</th><th>${tr('HN code')}</th><th>${tr('Course')}</th><th>${tr('Credits')}</th><th>${tr('Type')}</th><th>${tr('Majors / minors')}</th><th>${tr('Prerequisites')}</th>${
    data.terms.map((t) => `<th>${esc(t)}</th>`).join('')}</tr></thead>`;
  const body = list.map((c) => `<tr>
    <td><strong>${esc(c.id)}</strong></td><td class="hn${c.hn ? '' : ' none'}"${c.hn ? '' : ` title="${tr('No Hanoi code recorded')}"`}>${c.hn ? esc(c.hn) : '–'}</td><td>${esc(c.name)}</td><td>${c.credits}</td>
    <td>${c.required ? '<span class="chip req">' + esc(tr(c.category || 'Core')) + '</span>' : tr('Elective')}</td>
    <td>${groupChips(c, ' ')}</td>
    ${prereqCell(c)}
    ${data.terms.map((t) => offeringCell(c, t)).join('')}</tr>`).join('');
  $('#table').innerHTML = head + `<tbody>${body}</tbody>`;
  $('#count').textContent = tr('{n} of {total} courses (SGS offering)', { n: list.length, total: data.courses.length });
}

$('#program').textContent = data.code;          // red badge beside the page title; the full name shows on hover
$('#program').title = tr(data.program);
$('#filter').innerHTML = optionsHtml([['all', tr('All courses')], ['required', tr('Core courses')], ['elective', tr('Electives only')],
  ...groupFilterPairs(), ...listFilterPairs()]);
$('#offered').innerHTML = optionsHtml([['any', tr('Offered in any term')], ...data.terms.map((t) => [t, tr('Offered in {term}', { term: t })])]);
['input', 'change'].forEach((ev) => document.querySelectorAll('.toolbar > *').forEach((el) => el.addEventListener(ev, render)));
render();
