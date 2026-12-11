-- SQLite schema of the course planner data (Program, Course, Offering, Specialty).
-- Built and filled from the CSV tables in data/ by tools/build_sqlite.py. The web app does not use it yet;
-- it is the starting point for a future backend (shared data, admin screens, reports).
-- Foreign keys are enforced only when a connection runs: PRAGMA foreign_keys = ON;

PRAGMA foreign_keys = ON;

-- ---------- Program: a study program (one edition, one campus) ----------
CREATE TABLE program (
  code              TEXT PRIMARY KEY,                 -- BP162VI23
  title             TEXT NOT NULL,
  display_name      TEXT NOT NULL,                    -- shown in the app header
  ruleset           TEXT NOT NULL                     -- graduation rule implemented in shared/js/logic.js
                    CHECK (ruleset IN ('electives8', 'streams', 'techoptions', 'cs')),
  credits           INTEGER NOT NULL CHECK (credits > 0),
  max_uni_electives INTEGER NOT NULL DEFAULT 0 CHECK (max_uni_electives >= 0),
  option_name       TEXT,
  handbook_url      TEXT,
  label_core        TEXT,
  label_electives   TEXT,
  label_options     TEXT,
  label_uni         TEXT,
  label_group       TEXT,
  label_no_group    TEXT,
  summary           TEXT,
  sequence_note     TEXT,
  sort_order        INTEGER NOT NULL                  -- order on the program chooser
);

-- terms a program plans with (2026-1, 2026-2, ...)
CREATE TABLE program_term (
  program_code TEXT NOT NULL REFERENCES program(code) ON UPDATE CASCADE ON DELETE CASCADE,
  term         TEXT NOT NULL CHECK (term GLOB '[0-9][0-9][0-9][0-9]-[0-9]*'),
  sort_order   INTEGER NOT NULL,
  PRIMARY KEY (program_code, term)
);

-- ---------- Course: one row per course code, shared by every program ----------
CREATE TABLE course (
  code            TEXT PRIMARY KEY,                   -- COSC2174 (UELEC1..4 are the university elective placeholders)
  name            TEXT NOT NULL,
  credits         INTEGER NOT NULL CHECK (credits > 0),
  hanoi_code      TEXT,
  code_to_confirm INTEGER NOT NULL DEFAULT 0 CHECK (code_to_confirm IN (0, 1)),
  prereq_text     TEXT,
  prereq_source   TEXT,
  prereq_note     TEXT
);

-- ---------- Offering: a course run in a term ----------
CREATE TABLE offering (
  course_code TEXT NOT NULL REFERENCES course(code) ON UPDATE CASCADE ON DELETE CASCADE,
  term        TEXT NOT NULL CHECK (term GLOB '[0-9][0-9][0-9][0-9]-[0-9]*'),
  status      TEXT NOT NULL CHECK (status IN ('Yes', 'Yes - Online', 'Cancelled', 'No')),
  PRIMARY KEY (course_code, term)
);

-- ---------- Specialty group: a major or minor of a program ----------
CREATE TABLE specialty_group (
  program_code TEXT NOT NULL REFERENCES program(code) ON UPDATE CASCADE ON DELETE CASCADE,
  id           TEXT NOT NULL,                         -- minor:cloud-computing (unique inside a program)
  type         TEXT NOT NULL CHECK (type IN ('major', 'minor')),
  name         TEXT NOT NULL,
  need         INTEGER NOT NULL CHECK (need > 0),     -- courses needed to complete it
  rule         TEXT,                                  -- handbook wording
  cs_group     INTEGER NOT NULL DEFAULT 0 CHECK (cs_group IN (0, 1)),
  sort_order   INTEGER NOT NULL,
  PRIMARY KEY (program_code, id)
);

-- ---------- Specialty: what a course is in a program ----------
-- A course may have several rows in one program (core and member of a major and of a minor, for example).
CREATE TABLE specialty (
  id           INTEGER PRIMARY KEY,
  program_code TEXT NOT NULL REFERENCES program(code) ON UPDATE CASCADE ON DELETE CASCADE,
  course_code  TEXT NOT NULL REFERENCES course(code) ON UPDATE CASCADE ON DELETE CASCADE,
  type         TEXT NOT NULL CHECK (type IN ('core', 'major', 'minor', 'program_elective', 'university_elective')),
  category     TEXT CHECK (category IN ('Core', 'Capstone', 'STEM Future Tech')),  -- core only: label shown
  group_id     TEXT,                                  -- major / minor only
  group_order  INTEGER CHECK (group_order > 0),       -- place in the handbook list of the major / minor
  mandatory    INTEGER NOT NULL DEFAULT 0 CHECK (mandatory IN (0, 1)),
  option_list  TEXT,                                  -- program_elective only: it, general, tech, progopt
  sort_order   INTEGER NOT NULL,                      -- a program's course list follows each course's first row
  FOREIGN KEY (program_code, group_id) REFERENCES specialty_group(program_code, id) ON UPDATE CASCADE ON DELETE CASCADE,
  CHECK ((type = 'core') = (category IS NOT NULL)),
  CHECK ((type IN ('major', 'minor')) = (group_id IS NOT NULL)),
  CHECK ((type = 'program_elective') = (option_list IS NOT NULL)),
  CHECK (mandatory = 0 OR type IN ('major', 'minor'))
);
CREATE UNIQUE INDEX specialty_core_once  ON specialty (program_code, course_code) WHERE type = 'core';
CREATE UNIQUE INDEX specialty_group_once ON specialty (program_code, course_code, group_id) WHERE group_id IS NOT NULL;
CREATE UNIQUE INDEX specialty_list_once  ON specialty (program_code, course_code, option_list) WHERE option_list IS NOT NULL;
CREATE UNIQUE INDEX specialty_uni_once   ON specialty (program_code, course_code) WHERE type = 'university_elective';
CREATE INDEX specialty_by_course ON specialty (course_code);

-- the type of a major/minor row must match its group's type
CREATE TRIGGER specialty_group_type_ins BEFORE INSERT ON specialty
WHEN NEW.group_id IS NOT NULL AND NEW.type <> (SELECT type FROM specialty_group WHERE program_code = NEW.program_code AND id = NEW.group_id)
BEGIN SELECT RAISE(ABORT, 'specialty type does not match the type of its major/minor'); END;
CREATE TRIGGER specialty_group_type_upd BEFORE UPDATE ON specialty
WHEN NEW.group_id IS NOT NULL AND NEW.type <> (SELECT type FROM specialty_group WHERE program_code = NEW.program_code AND id = NEW.group_id)
BEGIN SELECT RAISE(ABORT, 'specialty type does not match the type of its major/minor'); END;

-- ---------- Recommended study order ----------
CREATE TABLE sequence_semester (
  program_code TEXT NOT NULL REFERENCES program(code) ON UPDATE CASCADE ON DELETE CASCADE,
  semester     INTEGER NOT NULL CHECK (semester > 0),  -- the program's own numbering
  year         INTEGER NOT NULL CHECK (year > 0),
  open_boxes   INTEGER NOT NULL DEFAULT 0 CHECK (open_boxes >= 0),
  PRIMARY KEY (program_code, semester)
);
CREATE TABLE sequence_course (
  program_code TEXT NOT NULL,
  semester     INTEGER NOT NULL,
  position     INTEGER NOT NULL,
  course_code  TEXT NOT NULL REFERENCES course(code) ON UPDATE CASCADE,
  PRIMARY KEY (program_code, semester, position),
  FOREIGN KEY (program_code, semester) REFERENCES sequence_semester(program_code, semester) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE TABLE sequence_slot (                           -- labels of the open boxes
  program_code TEXT NOT NULL,
  semester     INTEGER NOT NULL,
  position     INTEGER NOT NULL,
  label        TEXT NOT NULL,
  stream       INTEGER NOT NULL DEFAULT 0 CHECK (stream IN (0, 1)),  -- filled from the student's major/minor/stream
  PRIMARY KEY (program_code, semester, position),
  FOREIGN KEY (program_code, semester) REFERENCES sequence_semester(program_code, semester) ON UPDATE CASCADE ON DELETE CASCADE
);

-- ---------- Replaced / equivalent courses ----------
CREATE TABLE equivalence (
  id           INTEGER PRIMARY KEY,
  from_program TEXT NOT NULL REFERENCES program(code) ON UPDATE CASCADE ON DELETE CASCADE,
  from_code    TEXT NOT NULL REFERENCES course(code) ON UPDATE CASCADE,
  to_program   TEXT NOT NULL REFERENCES program(code) ON UPDATE CASCADE ON DELETE CASCADE,
  to_code      TEXT NOT NULL REFERENCES course(code) ON UPDATE CASCADE,
  note         TEXT,
  UNIQUE (from_program, from_code, to_program, to_code)
);

-- ---------- Views for reading ----------
-- every course of every program with its roles on one line
CREATE VIEW v_program_course AS
SELECT s.program_code, s.course_code, c.name, c.credits,
       MAX(s.type = 'core') AS is_core,
       MAX(CASE WHEN s.type = 'core' THEN s.category END) AS category,
       GROUP_CONCAT(CASE WHEN s.type IN ('major', 'minor') THEN g.name END, '; ') AS majors_minors,
       GROUP_CONCAT(s.option_list, '; ') AS option_lists,
       MIN(s.sort_order) AS sort_order
FROM specialty s
JOIN course c ON c.code = s.course_code
LEFT JOIN specialty_group g ON g.program_code = s.program_code AND g.id = s.group_id
GROUP BY s.program_code, s.course_code;

-- members of each major / minor in handbook order
CREATE VIEW v_group_member AS
SELECT g.program_code, g.type, g.id AS group_id, g.name AS group_name, g.need,
       s.group_order, s.course_code, c.name AS course_name, s.mandatory
FROM specialty_group g
JOIN specialty s ON s.program_code = g.program_code AND s.group_id = g.id
JOIN course c ON c.code = s.course_code;

-- which programs use a course, and as what
CREATE VIEW v_course_usage AS
SELECT c.code, c.name, s.program_code, s.type, COALESCE(s.category, g.name, s.option_list) AS detail
FROM course c
JOIN specialty s ON s.course_code = c.code
LEFT JOIN specialty_group g ON g.program_code = s.program_code AND g.id = s.group_id;

-- offerings of the courses of each program
CREATE VIEW v_program_offering AS
SELECT DISTINCT s.program_code, o.course_code, c.name, o.term, o.status
FROM specialty s
JOIN offering o ON o.course_code = s.course_code
JOIN course c ON c.code = s.course_code;
