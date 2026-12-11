"""Builds the SQLite database data/course_planner.db from data/schema.sql and the CSV tables in data/.

Run from the project folder:   python -I tools/build_sqlite.py [output.db]
Only the Python standard library is needed. The database is rebuilt from scratch each time, so the CSV tables stay
the place to edit data until the app moves to the database. Every constraint of the schema (keys, foreign keys,
allowed values) is checked while loading; the script stops on the first broken row and names it.
The web app does not read the database yet.
"""
import csv, os, sqlite3, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
DATA = os.path.join(ROOT, 'data')
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(DATA, 'course_planner.db')


def read(name):
    with open(os.path.join(DATA, name), newline='', encoding='utf-8-sig') as f:
        lines = [l for l in f if l.strip() and not l.lstrip().startswith('#')]
    return [{k: (v or '').strip() for k, v in r.items() if k is not None} for r in csv.DictReader(lines)]


none = lambda v: v if v != '' else None
num = lambda v: int(v) if v != '' else None
flag = lambda v: 1 if v.lower() in ('yes', 'y', 'true', '1', 'x') else 0

tmp = OUT + '.tmp'
if os.path.exists(tmp):
    os.remove(tmp)
db = sqlite3.connect(tmp)
db.execute('PRAGMA foreign_keys = ON')
with open(os.path.join(DATA, 'schema.sql'), encoding='utf-8') as f:
    db.executescript(f.read())


def load(table, name, rows, cols):
    sql = f"INSERT INTO {table} ({', '.join(cols)}) VALUES ({', '.join('?' * len(cols))})"
    for i, r in enumerate(rows, start=2):
        try:
            db.execute(sql, r)
        except sqlite3.Error as e:
            db.close()
            os.remove(tmp)
            sys.exit(f'course_planner.db was NOT written: {name} row {i}: {e}\n  values: {r}')
    print(f'  {table:<18} {len(rows):>4} rows')


print('Loading', os.path.relpath(OUT, ROOT))
programs = read('programs.csv')
load('program', 'programs.csv', [
    (r['code'], r['title'], r['display_name'], r['ruleset'], num(r['credits']), num(r['max_uni_electives']) or 0,
     none(r['option_name']), none(r['handbook_url']), none(r['label_core']), none(r['label_electives']), none(r['label_options']),
     none(r['label_uni']), none(r['label_group']), none(r['label_no_group']), none(r['summary']), none(r['sequence_note']), i)
    for i, r in enumerate(programs, start=1)],
    ['code', 'title', 'display_name', 'ruleset', 'credits', 'max_uni_electives', 'option_name', 'handbook_url', 'label_core',
     'label_electives', 'label_options', 'label_uni', 'label_group', 'label_no_group', 'summary', 'sequence_note', 'sort_order'])
load('program_term', 'programs.csv', [(r['code'], t, i) for r in programs for i, t in enumerate(r['terms'].split(), start=1)],
     ['program_code', 'term', 'sort_order'])

load('course', 'courses.csv', [
    (r['code'], r['name'], num(r['credits']), none(r['hanoi_code']), flag(r['code_to_confirm']),
     none(r['prereq_text']), none(r['prereq_source']), none(r['prereq_note'])) for r in read('courses.csv')],
    ['code', 'name', 'credits', 'hanoi_code', 'code_to_confirm', 'prereq_text', 'prereq_source', 'prereq_note'])

load('offering', 'offerings.csv', [(r['course'], r['term'], r['status'] or 'No') for r in read('offerings.csv')],
     ['course_code', 'term', 'status'])

load('specialty_group', 'specialty_groups.csv', [
    (r['program'], r['id'], r['type'], r['name'], num(r['need']), none(r['rule']), flag(r['cs_group']), i)
    for i, r in enumerate(read('specialty_groups.csv'), start=1)],
    ['program_code', 'id', 'type', 'name', 'need', 'rule', 'cs_group', 'sort_order'])

rows = []
for i, r in enumerate(read('specialties.csv'), start=1):
    t, g = r['type'], r['group']
    rows.append((r['program'], r['course'], t,
                 (g or 'Core') if t == 'core' else None,
                 g if t in ('major', 'minor') else None,
                 num(r['group_order']) if t in ('major', 'minor') else None,
                 flag(r['mandatory']),
                 g if t == 'program_elective' else None,
                 i))
load('specialty', 'specialties.csv', rows,
     ['program_code', 'course_code', 'type', 'category', 'group_id', 'group_order', 'mandatory', 'option_list', 'sort_order'])

seq = read('sequence.csv')
load('sequence_semester', 'sequence.csv', [(r['program'], num(r['semester']), num(r['year']), num(r['open']) or 0) for r in seq],
     ['program_code', 'semester', 'year', 'open_boxes'])
load('sequence_course', 'sequence.csv',
     [(r['program'], num(r['semester']), k, code) for r in seq for k, code in enumerate(r['courses'].split(), start=1)],
     ['program_code', 'semester', 'position', 'course_code'])
slot_rows = []
for r in seq:
    for k, s in enumerate([x.strip() for x in r['slots'].split(';') if x.strip()], start=1):
        stream = s.endswith('[stream]')
        slot_rows.append((r['program'], num(r['semester']), k, s[:-len('[stream]')].strip() if stream else s, int(stream)))
load('sequence_slot', 'sequence.csv', slot_rows, ['program_code', 'semester', 'position', 'label', 'stream'])

load('equivalence', 'equivalences.csv', [
    (r['from_program'], r['from_code'], r['to_program'], r['to_code'], none(r.get('note', ''))) for r in read('equivalences.csv')],
    ['from_program', 'from_code', 'to_program', 'to_code', 'note'])

broken = db.execute('PRAGMA foreign_key_check').fetchall() + [x for x in db.execute('PRAGMA integrity_check') if x[0] != 'ok']
if broken:
    db.close()
    os.remove(tmp)
    sys.exit(f'course_planner.db was NOT written: {broken[:5]}')
db.commit()
db.execute('VACUUM')
db.close()
os.replace(tmp, OUT)
print('Done:', os.path.relpath(OUT, ROOT))
