"""Builds data/programs/bp094.js: BP094VRI, Bachelor of Computer Science (RMIT Saigon South).
Source: the RMIT handbook program guide (handbook.rmit.edu.au ... p5_code=BP094VRI) and the RMIT Vietnam program page.
Courses that already appear in another program file reuse that file's name, Hanoi code, prerequisite and 2026 offering
(BP162VI23 first, because its offering comes from the SGS schedule file). Courses that appear nowhere else take the
handbook's Vietnam semesters written below.
Run from the project folder:  python3 -I tools/make_bp094.py data/programs/bp094.js
then:                         python3 -I tools/add_uni_electives.py
Teaching periods: 1,2,3 = Vietnam Semester 1,2,3 of 2026; '-' = none listed.
"""
import sys, json
TERMS = ['2026-1', '2026-2', '2026-3']
OTHERS = [('bp162vi23', 'BP162VI23'), ('bh120vri23', 'BH120VRI23'), ('bp162opvi', 'BP162OPVI'), ('bh120', 'BH120')]
known, known_off = {}, {}
for f, code in OTHERS:
    p = json.loads(open(f'data/programs/{f}.js', encoding='utf-8').read().split(f'window.PROGRAMS["{code}"] = ', 1)[1].rsplit(';', 1)[0])
    for c in p['courses']:
        if c.get('uni') or c['id'].endswith('-TBC'): continue
        known.setdefault(c['id'], c)
        if c['id'] in p['offerings']: known_off.setdefault(c['id'], p['offerings'][c['id']])

# code|name|credit points|handbook Vietnam semesters|category
CORE = """
COSC3054|Java Programming Bootcamp|12|3|Core
COSC3056|Java Programming Studio|24|-|Core
INTE2633|Introduction to Cyber Security|12|13|Core
COSC2174|Data Communication and Net-Centric Computing|12|13|Core
COSC1472|C++ Programming Bootcamp|12|-|Core
COSC1478|C++ Programming Studio|24|-|Core
MATH1374|Mathematics for Computing 1|12|-|Core
ISYS3416|Software Engineering Fundamentals for IT|12|13|Core
COSC1481|Essentials of Computing|12|-|Core
COSC2469|Algorithms and Analysis|12|12|Core
COSC2968|Foundations of Artificial Intelligence|12|2|Core
COSC2502|Programming Project 1|12|1|Capstone
COSC2503|Programming Project 2|12|2|Capstone
"""
# Year Two program option: one of these (12 credit points). It cannot also count towards a major or minor.
PROGRAM_OPTIONS = ['COSC2101', 'COSC2129', 'COSC2753']

# Courses not listed in any other program file: name and handbook Vietnam semesters.
NEW = {
    'COSC2087': ('Computing Theory', '2'),
    'COSC2099': ('Operating Systems Principles', '-'),
    'COSC1484': ('Intelligent Decision Making', '-'),
}
HANDBOOK_SEMS = {   # used only when no other program file has an offering for the course
    'COSC2129': '2', 'COSC2753': '2', 'COSC2101': '3', 'COSC2638': '2', 'COSC3068': '3',
}

# (id, type, name, cs, members, mandatory). cs = a Computer Science major/minor ("CS option" courses come from these).
GROUPS = [
    ('major:advanced-computer-science', 'Major', 'Advanced Computer Science', True,
     ['COSC2087', 'COSC2099', 'COSC2129', 'COSC2638', 'COSC2753', 'COSC3167', 'ISYS3490', 'COSC3068', 'COSC1484'], []),
    ('major:cyber-security', 'Major', 'Cyber Security', True,
     ['COSC2174', 'COSC2539', 'INTE2548', 'INTE2585', 'INTE2635', 'INTE2637', 'INTE2639', 'INTE2706', 'INTE2641', 'COSC3079'], []),
    ('major:enterprise-systems-development', 'Major', 'Enterprise Systems Development', True,
     ['COSC2440', 'COSC2469', 'COSC2769', 'ISYS2092', 'ISYS2099', 'COSC2450', 'COSC3062', 'COSC2101', 'COSC2790', 'ISYS3461',
      'COSC3159', 'COSC3162', 'COSC3092', 'COSC2543'], []),
    ('minor:ai-and-machine-learning', 'Minor', 'AI & Machine Learning', True,
     ['COSC2129', 'COSC3066', 'COSC2753', 'COSC3068', 'ISYS3490', 'COSC3167', 'COSC3070'], []),
    ('minor:cloud-computing', 'Minor', 'Cloud Computing', True,
     ['COSC2766', 'COSC2822', 'COSC2825', 'COSC2638', 'COSC2930', 'INTE2639'], []),
    ('minor:creative-computing', 'Minor', 'Creative Computing', True, ['COSC3072', 'COSC3169', 'COSC3074', 'COSC3066'], []),
    ('minor:cyber-assurance', 'Minor', 'Cyber Assurance', True,
     ['COSC2174', 'COSC2539', 'INTE2548', 'INTE2635', 'INTE2639', 'COSC3079'], []),
    ('minor:data-science', 'Minor', 'Data Science', True, ['COSC2789', 'COSC3081', 'MATH2459', 'MATH2474', 'COSC3171', 'COSC3077'], []),
    # Further Programming (12 cp) + 36 cp from the list; Full Stack Development is required when it is not a core course (it is not in BP094)
    ('minor:enterprise-systems-development', 'Minor', 'Enterprise Systems Development', True,
     ['COSC2440', 'COSC2769', 'ISYS2092', 'ISYS2099', 'COSC2450', 'COSC3062', 'COSC2101', 'COSC2790', 'COSC2469', 'COSC3092', 'COSC2543'],
     ['COSC2440', 'COSC2769']),
    ('minor:digital-economy', 'Minor', 'Digital Economy', False, ['ECON1624', 'INTE2581', 'ECON1558', 'BAFI3250'], []),
    ('minor:entrepreneurship', 'Minor', 'Entrepreneurship', False, ['BUSM3299', 'BUSM4092', 'BUSM4294', 'BUSM4186'], []),
]

COMBO = ('Combination course', True); PO = ('Program option', False)
SEQUENCE = [   # from the program page's semester view
    (1, ['COSC3054', 'INTE2633', 'COSC2174'], []),
    (2, ['COSC3056', 'MATH1374'], []),
    (3, ['COSC1472', 'COSC1478'], []),
    (4, ['ISYS3416', 'COSC1481'], [COMBO]),
    (5, ['COSC2469'], [COMBO, COMBO]),
    (6, ['COSC2968'], [PO, COMBO]),
    (7, ['COSC2502'], [COMBO, COMBO]),
    (8, ['COSC2503'], [COMBO, COMBO]),
]
YEAR = lambda s: (s - 1) // 3 + 1

def sems_row(sems):
    return {t: ('Yes' if str(i + 1) in sems else '') for i, t in enumerate(TERMS)}

courses, offerings = {}, {}
def add(code, name=None, credits=12, required=False, category=None, sems='-'):
    k = known.get(code)
    courses[code] = {'id': code, 'hn': k['hn'] if k else None, 'name': name or (k and k['name']) or NEW[code][0],
                     'credits': credits, 'required': required, 'category': category, 'groups': [], 'lists': [],
                     'prereq': k.get('prereq') if k else None}
    if code in known_off: offerings[code] = known_off[code]
    elif sems != '-': offerings[code] = sems_row(sems)
    return courses[code]

for line in CORE.strip().splitlines():
    code, name, cp, sems, cat = line.split('|')
    add(code, name, int(cp), True, cat, sems)
core_ids = list(courses)

groups = []
for gid, typ, name, cs, members, mandatory in GROUPS:
    keep = [m for m in members if m not in core_ids]          # a core course cannot also count towards a major or minor
    groups.append({'id': gid, 'type': typ, 'name': name, 'cs': cs, 'rule': f'Complete {96 if typ == "Major" else 48} credit points',
                   'members': keep, 'mandatory': mandatory, 'need': 8 if typ == 'Major' else 4})
    for m in keep:
        c = courses.get(m) or add(m, category=typ, sems=NEW.get(m, (None, HANDBOOK_SEMS.get(m, '-')))[1])
        c['groups'].append(gid)
for m in PROGRAM_OPTIONS:
    c = courses.get(m) or add(m, category='Program option', sems=HANDBOOK_SEMS.get(m, '-'))
    c['lists'].append('progopt')

assert sorted(core_ids) == sorted(i for _, ids, _ in SEQUENCE for i in ids), 'sequence must list every core course once'
assert len(core_ids) == 13 and sum(courses[c]['credits'] for c in core_ids) == 180
assert sum(len(o) for _, _, o in SEQUENCE) == 9
sequence = [{'sem': s, 'year': YEAR(s), 'courses': ids, 'open': len(o), 'slots': [{'label': l, 'stream': st} for l, st in o]}
            for s, ids, o in SEQUENCE]
data = {
  'code': 'BP094', 'title': 'Bachelor of Computer Science (BP094)', 'program': 'BP094VRI (Saigon South)',
  'ruleset': 'cs', 'programCredits': 288, 'maxUni': 4,
  'handbookUrl': 'https://handbook.rmit.edu.au/ords/r/rmit/catalogue/program?p5_code=BP094VRI',
  'labels': {'core': 'Core / Capstone', 'electives': 'Program option + combination (9 courses)',
             'options': 'Major / minor / program option courses completed (each course counted once)', 'uni': 'University electives completed'},
  'summary': '13 core courses, 1 Year Two program option and 8 combination courses: 1 major, 2 minors, '
             'or a CS minor with CS options or university electives (288 credit points, ACS accredited).',
  'sequenceNote': 'Order from the program page\'s semester view. The program option box (semester 6) takes one of '
                  'Software Engineering: Process and Tools, Artificial Intelligence or Machine Learning.',
  'terms': TERMS, 'courses': list(courses.values()), 'groups': groups, 'offerings': offerings, 'sequence': sequence,
}
open(sys.argv[1], 'w', encoding='utf-8').write('// generated by tools/make_bp094.py - do not edit by hand\nwindow.PROGRAMS = window.PROGRAMS || {};\n'
                                               'window.PROGRAMS["BP094"] = ' + json.dumps(data, indent=1) + ';\n')
print(len(courses), 'courses,', len(core_ids), 'core,', len(groups), 'majors/minors')
print('no offering data:', [c for c in courses if c not in offerings])
print('not in other programs:', [c for c in courses if c not in known])
