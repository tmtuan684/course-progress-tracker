// transcript.js - turns the text lines of an RMIT "Academic History Report" (see pdf-text.js) into students and course rows.
// Transcript.parse(pages) -> [{ id, name, program, plan, specialisations, pages (1-based PDF pages), rows: [{ term, code, title, mark, grade, units, date, transfer, status }] }]
// One file may hold several students (a staff report); a student's rows may run over more than one page.
const Transcript = (() => {
  const TERM = /^[A-Za-z]+\d?\s+\d{4}$/;           // Viet1 2025, Sem2 2024, Summer 2024
  const CODE = /^[A-Z]{3,4}\d{4}$/;                 // COSC2174, LAW2619
  const DATE = /^\d{1,2}-[A-Z]{3}-\d{4}$/;          // 16-JUN-2025
  const ENROLLED_UNITS = /^\[\s*(\d+(?:\.\d+)?)\s*\]$/;   // "[ 12 ]": enrolled, no result yet
  const NUMBER = /^\d+(?:\.\d+)?$/;
  const WORD = /^[A-Z]{1,4}$/;

  // What a grade means for the planner. EX (credit transfer / exemption) counts as completed.
  const PASSED = ['HD', 'DI', 'CR', 'PA', 'PX', 'CP', 'SA'];
  const CREDIT = ['EX', 'CT', 'RPL'];
  const FAILED = ['NN', 'NH', 'NC', 'F'];
  const WITHDRAWN = ['WDR', 'WD', 'W', 'WDN', 'DNS'];
  function status(row) {
    if (!row.grade) return row.enrolled ? 'enrolled' : 'other';
    if (PASSED.includes(row.grade)) return 'passed';
    if (CREDIT.includes(row.grade)) return 'credit';
    if (FAILED.includes(row.grade)) return 'failed';
    if (WITHDRAWN.includes(row.grade)) return 'withdrawn';
    return 'other';
  }
  const completed = (row) => row.status === 'passed' || row.status === 'credit';

  // The columns after the course title: [mark] [grade] [unit value or "[ 12 ]"] [graded date], blanks already dropped.
  function rest(tokens) {
    const r = { mark: '', grade: '', units: '', date: '', enrolled: false };
    const left = [];
    for (const t of tokens) {
      if (DATE.test(t)) r.date = t;
      else if (ENROLLED_UNITS.test(t)) { r.units = t.match(ENROLLED_UNITS)[1]; r.enrolled = true; }
      else left.push(t);
    }
    const g = left.map((t, i) => (WORD.test(t) ? i : -1)).filter((i) => i >= 0).pop();   // the grade is the last word
    if (g !== undefined) {
      r.grade = left[g];
      if (g > 0) r.mark = left[g - 1];                       // a number, or the same word again (NN NN, WDR WDR)
      const after = left.slice(g + 1).find((t) => NUMBER.test(t));
      if (after && !r.units) r.units = after;
    } else if (left.length) {
      r.mark = left[0];
    }
    return r;
  }

  function parse(pages) {
    const students = [];
    let cur = null;
    pages.forEach((lines, p) => {
      let transfer = false, inSpecs = false;
      const onPage = () => { if (cur && !cur.pages.includes(p + 1)) cur.pages.push(p + 1); };
      for (let k = 0; k < lines.length; k++) {
        const line = lines[k];
        const head = line[0];
        if (head === 'Student:' && line[1]) {
          const id = line[1].split(' - ')[0].trim();
          const name = line[1].split(' - ').slice(1).join(' - ').trim();
          cur = students.find((s) => s.id === id);
          if (!cur) { cur = { id, name, program: '', plan: '', specialisations: [], pages: [], rows: [] }; students.push(cur); }
          onPage();
          transfer = false;
          continue;
        }
        if (!cur) continue;
        if (head === 'Program:' && line[1]) { cur.program = cur.program || line[1]; continue; }
        const plan = head.match(/^([A-Z]{2}\d{3}[A-Z0-9]+) - /);
        if (plan && !cur.plan) { cur.plan = plan[1]; continue; }
        if (head === 'Majors/Minors') { inSpecs = true; continue; }
        if (inSpecs) {
          if ((head === 'Major' || head === 'Minor') && line[1]) { cur.specialisations.push(`${head}: ${line.slice(1).join(' ')}`); continue; }
          if (/^(Major|Minor)\s+\S/.test(head)) { cur.specialisations.push(head.replace(/^(Major|Minor)\s+/, '$1: ')); continue; }
          inSpecs = false;
        }
        if (/^Transfer Credit/.test(head)) { transfer = true; continue; }
        if (/^Programs Contributing/.test(head)) { transfer = false; continue; }
        if (TERM.test(head) && CODE.test(line[1] || '')) {
          const title = line[2] && !DATE.test(line[2]) && !ENROLLED_UNITS.test(line[2]) ? line[2] : '';
          const row = { term: head, code: line[1], title, ...rest(line.slice(title ? 3 : 2)), transfer };
          if (transfer && !row.grade) row.grade = 'EX';
          row.status = status(row);
          delete row.enrolled;
          cur.rows.push(row);
          onPage();
        }
      }
    });
    return students;
  }

  // Program courses whose name looks like a transcript title (another code, e.g. an older version of the course).
  // Words of 3+ letters are compared; "Comm" matches "Communication" (one word starts the other, 4+ letters).
  // Both names must share at least two words and 60% of the words of each. Best matches first, at most three.
  const STOP = new Set(['and', 'the', 'for', 'with', 'from', 'into']);
  const words = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter((w) => w.length >= 3 && !STOP.has(w) && !/^\d+$/.test(w));
  const sameWord = (a, b) => a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a)));
  function similar(title, courses) {
    const A = words(title);
    if (A.length < 2) return [];
    return courses.map((c) => {
      const B = words(c.name);
      const a = A.filter((x) => B.some((y) => sameWord(x, y))).length, b = B.filter((y) => A.some((x) => sameWord(x, y))).length;
      return { c, score: a >= 2 && b >= 2 ? Math.min(a / A.length, b / B.length) : 0 };
    }).filter((x) => x.score >= 0.6).sort((x, y) => y.score - x.score).slice(0, 3).map((x) => x.c);
  }

  // "Giaimo,Joseph Gianni" -> "Joseph Gianni Giaimo"
  const displayName = (name) => (name.includes(',') ? name.split(',').slice(1).join(' ').trim() + ' ' + name.split(',')[0].trim() : name).trim();

  return { parse, completed, displayName, status, similar };
})();

if (typeof module !== 'undefined') module.exports = { Transcript };
