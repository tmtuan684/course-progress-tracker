"""Builds data/data.js (what the pages load) from the CSV tables in data/.

Run from the project folder after editing any CSV:   python -I tools/build_data.py
Only the Python standard library is needed. The script stops with a clear message if a row refers to a program,
course or major/minor that does not exist, or uses an unknown type, so a typo never reaches the site.

Tables (one header row each; edit them in Excel and save as "CSV UTF-8"):
  programs.csv          one row per program
  courses.csv           one row per course code, shared by every program
  offerings.csv         course, term, status (Yes, Yes - Online, Cancelled or No)
  specialty_groups.csv  the majors and minors of each program
  specialties.csv       what a course is in a program: core, major, minor, program_elective or university_elective
  sequence.csv          the recommended study order of each program
  equivalences.csv      replaced / equivalent courses between programs (lines starting with # are ignored)
"""
import csv, json, os, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
DATA = os.path.join(ROOT, 'data')
TYPES = ('core', 'major', 'minor', 'program_elective', 'university_elective')
problems = []


def read(name):
    path = os.path.join(DATA, name)
    with open(path, newline='', encoding='utf-8-sig') as f:
        lines = [l for l in f if l.strip() and not l.lstrip().startswith('#')]
    rows = list(csv.DictReader(lines))
    for i, r in enumerate(rows, start=2):
        r['_where'] = f'{name} row {i}'
        for k in list(r):
            if k is None:                                   # more cells than headers
                problems.append(f'{name} row {i}: more cells than column headers')
                del r[k]
            elif isinstance(r[k], str):
                r[k] = r[k].strip()
    return rows


def need(r, *cols):
    for c in cols:
        if not r.get(c):
            problems.append(f"{r['_where']}: '{c}' is empty")


def num(r, col, default=None):
    v = r.get(col, '')
    if v == '':
        return default
    try:
        return int(v)
    except ValueError:
        problems.append(f"{r['_where']}: '{col}' must be a whole number, not '{v}'")
        return default


yes = lambda v: v.strip().lower() in ('yes', 'y', 'true', '1', 'x')
opt = lambda v: v if v != '' else None

programs = read('programs.csv')
courses = read('courses.csv')
offerings = read('offerings.csv')
groups = read('specialty_groups.csv')
specialties = read('specialties.csv')
sequence = read('sequence.csv')
equivalences = read('equivalences.csv')

# ---------- courses (shared) ----------
course_by = {}
for r in courses:
    need(r, 'code', 'name', 'credits')
    if r['code'] in course_by:
        problems.append(f"{r['_where']}: course {r['code']} is listed twice")
    course_by[r['code']] = r

def course_record(code):
    r = course_by[code]
    rec = {'id': code, 'hn': opt(r.get('hanoi_code', '')), 'name': r['name'], 'credits': num(r, 'credits', 12),
           'required': False, 'category': None, 'groups': [], 'lists': []}
    if yes(r.get('code_to_confirm', '')):
        rec['codeTbc'] = True
    has_prereq = any(r.get(k) for k in ('prereq_text', 'prereq_source', 'prereq_note'))
    rec['prereq'] = {'text': r.get('prereq_text', ''), 'source': r.get('prereq_source', ''), 'note': r.get('prereq_note', '')} if has_prereq else None
    return rec

# ---------- offerings (shared) ----------
offer = {}
for r in offerings:
    need(r, 'course', 'term')
    if r['course'] not in course_by:
        problems.append(f"{r['_where']}: unknown course {r['course']} (add it to courses.csv)")
    status = r.get('status', '')
    if status not in ('Yes', 'Yes - Online', 'Cancelled', 'No', ''):
        problems.append(f"{r['_where']}: status must be Yes, Yes - Online, Cancelled or No, not '{status}'")
    offer.setdefault(r['course'], {})[r['term']] = '' if status in ('No', '') else status

# ---------- programs ----------
out = {}
for r in programs:
    need(r, 'code', 'title', 'display_name', 'ruleset', 'credits')
    p = {'code': r['code'], 'title': r['title'], 'program': r['display_name'], 'ruleset': r['ruleset']}
    if r.get('option_name'):
        p['optionName'] = r['option_name']
    p['programCredits'] = num(r, 'credits')
    p['maxUni'] = num(r, 'max_uni_electives', 0)
    p['handbookUrl'] = r.get('handbook_url', '')
    labels = {k: r.get('label_' + c, '') for k, c in
              (('core', 'core'), ('electives', 'electives'), ('options', 'options'), ('uni', 'uni'), ('group', 'group'), ('noGroup', 'no_group'))}
    p['labels'] = {k: v for k, v in labels.items() if v}
    p['summary'] = r.get('summary', '')
    if r.get('sequence_note'):
        p['sequenceNote'] = r['sequence_note']
    p['terms'] = r.get('terms', '').split()
    p['courses'], p['groups'], p['offerings'], p['sequence'] = [], [], {}, []
    if r['code'] in out:
        problems.append(f"{r['_where']}: program {r['code']} is listed twice")
    out[r['code']] = p

def program_of(r):
    p = out.get(r.get('program'))
    if not p:
        problems.append(f"{r['_where']}: unknown program '{r.get('program')}' (add it to programs.csv)")
    return p

# majors and minors
group_by = {}
for r in groups:
    p = program_of(r)
    need(r, 'id', 'type', 'name')
    if r['type'] not in ('major', 'minor'):
        problems.append(f"{r['_where']}: type must be major or minor, not '{r['type']}'")
    if not p:
        continue
    g = {'id': r['id'], 'type': r['type'].capitalize(), 'name': r['name']}
    if yes(r.get('cs_group', '')):
        g['cs'] = True
    g.update({'rule': r.get('rule', ''), 'members': [], 'mandatory': [], 'need': num(r, 'need', 4)})
    if (p['code'], r['id']) in group_by:
        problems.append(f"{r['_where']}: {r['id']} is listed twice for {p['code']}")
    group_by[(p['code'], r['id'])] = g
    p['groups'].append(g)

# what each course is in each program
course_in = {}
members = {}
for r in specialties:
    p = program_of(r)
    need(r, 'course', 'type')
    code, t, grp = r['course'], r['type'], r.get('group', '')
    if code not in course_by:
        problems.append(f"{r['_where']}: unknown course {code} (add it to courses.csv)")
        continue
    if t not in TYPES:
        problems.append(f"{r['_where']}: type must be one of {', '.join(TYPES)}, not '{t}'")
        continue
    if not p:
        continue
    key = (p['code'], code)
    if key not in course_in:                                  # first row of a course sets its place in the program's list
        course_in[key] = course_record(code)
        p['courses'].append(course_in[key])
    c = course_in[key]
    if t == 'core':
        c['required'], c['category'] = True, grp or 'Core'
    elif t in ('major', 'minor'):
        g = group_by.get((p['code'], grp))
        if not g:
            problems.append(f"{r['_where']}: {grp or '(empty group)'} is not a {t} of {p['code']} in specialty_groups.csv")
            continue
        if g['type'].lower() != t:
            problems.append(f"{r['_where']}: {grp} is a {g['type'].lower()}, not a {t}")
        if grp in c['groups']:
            problems.append(f"{r['_where']}: {code} is listed twice in {grp}")
            continue
        c['groups'].append(grp)
        members.setdefault((p['code'], grp), []).append((num(r, 'group_order', 999), code))
        if yes(r.get('mandatory', '')):
            g['mandatory'].append(code)
    elif t == 'program_elective':
        if not grp:
            problems.append(f"{r['_where']}: a program_elective needs the option list in 'group' (for example it, general, tech, progopt)")
            continue
        c['lists'].append(grp)
    else:                                                     # university_elective: a placeholder box the student ticks
        c['lists'].append('uni')
        c['uni'] = True

for (pc, gid), lst in members.items():                        # members in the handbook's listing order
    group_by[(pc, gid)]['members'] = [code for _, code in sorted(lst, key=lambda x: x[0])]
for g in group_by.values():
    g['mandatory'] = [m for m in g['members'] if m in g['mandatory']]

for p in out.values():
    ids = {c['id'] for c in p['courses']}
    p['offerings'] = {c['id']: offer[c['id']] for c in p['courses'] if c['id'] in offer}

# recommended study order
for r in sequence:
    p = program_of(r)
    if not p:
        continue
    codes = r.get('courses', '').split()
    known = {c['id'] for c in p['courses']}
    for code in codes:
        if code not in known:
            problems.append(f"{r['_where']}: {code} is not a course of {p['code']} in specialties.csv")
    slots = []
    for s in [x.strip() for x in r.get('slots', '').split(';') if x.strip()]:
        stream = s.endswith('[stream]')
        slots.append({'label': s[:-len('[stream]')].strip() if stream else s, 'stream': stream})
    is_open = num(r, 'open', 0)
    if slots and len(slots) != is_open:
        problems.append(f"{r['_where']}: 'open' is {is_open} but {len(slots)} slot label(s) are given")
    p['sequence'].append({'sem': num(r, 'semester'), 'year': num(r, 'year'), 'courses': codes, 'open': is_open, 'slots': slots})

equiv = []
for r in equivalences:
    need(r, 'from_program', 'from_code', 'to_program', 'to_code')
    equiv.append({k: r.get(k, '') for k in ('from_program', 'from_code', 'to_program', 'to_code', 'note')})

if problems:
    print('data/data.js was NOT written. Fix these first:', file=sys.stderr)
    for m in problems:
        print('  - ' + m, file=sys.stderr)
    sys.exit(1)

js = ('// generated by tools/build_data.py from the CSV tables in data/ - do not edit by hand; edit the CSV files and run it again\n'
      'window.PROGRAMS = ' + json.dumps(out, indent=1, ensure_ascii=False) + ';\n'
      'window.EQUIVALENCES = ' + json.dumps(equiv, indent=1, ensure_ascii=False) + ';\n')
with open(os.path.join(DATA, 'data.js'), 'w', encoding='utf-8', newline='\n') as f:
    f.write(js)
print(f"data/data.js written: {len(out)} programs, {len(course_by)} courses, {len(offer)} courses with offerings, "
      f"{len(group_by)} majors/minors, {len(specialties)} specialty rows")
