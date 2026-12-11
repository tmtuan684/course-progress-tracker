# SSET IT & SE & CS Study Plan (RMIT Vietnam: BP162VI23, BP162OPVI, BH120, BH120VRI23, BH120VH, BP094VRI and BP094VH)

A small web app where a student ticks completed courses, sees progress toward the degree, and plans courses for upcoming semesters. It is plain HTML, CSS and JavaScript with no framework, no build step and no server. It does the same job as `Course_List.xlsx`, but handles course-selection rules that were awkward in Excel.

## Run it

Keep the folder structure as it is and double-click `index.html` at the top (it opens the My progress page, which sends a new visitor to the program chooser). To share it with students, upload the site (everything except `tools/`, `data/source/`, `data/*.csv`, `data/schema.sql`, `data/course_planner.db` and `README.md`) to any static host (GitHub Pages, Netlify, a university web space). Link or embed (for example an iframe in Canvas) the top `index.html`; it keeps `?program=...`, so `index.html?program=BH120` still works.

## Folders

```
index.html            entry point: forwards to pages/progress/progress.html (keeps ?program=...)
favicon.ico
pages/                one folder per page: its HTML and its own script
  programs/           programs.html, programs.js     choose a program (first page)
  progress/           progress.html, progress.js     My progress
  courses/            courses.html, courses.js       Course list and offering
  sequence/           sequence.html, sequence.js     Course sequence
shared/               used by every page
  css/style.css
  js/                 i18n-vi.js, i18n.js, nav.js, logic.js, ui.js
  fonts/, icons/
data/                 the data, as CSV tables you edit (in Excel or any text editor)
  programs.csv        programs
  courses.csv         courses, shared by every program
  offerings.csv       which term each course runs
  specialty_groups.csv  the majors and minors of each program
  specialties.csv     what each course is in each program (core, major, minor, program elective, university elective)
  sequence.csv        recommended study order of each program
  equivalences.csv    replaced / equivalent courses across programs
  data.js             built from the CSV files by tools/build_data.py; the only data file the pages load
  schema.sql          SQLite schema of the same data (for a future backend; not used by the app yet)
  course_planner.db   SQLite database built by tools/build_sqlite.py
  source/             inputs for the generators (Excel lists, handbook text, CSV); not loaded by the site
tools/build_data.py   turns the CSV tables into data/data.js; not needed to run the site
tools/build_sqlite.py fills data/course_planner.db from schema.sql and the CSV tables
```

Pages refer to everything with relative paths (`../../shared/...`, `../../data/...`, `../courses/courses.html`), so the site works from disk and from any sub-folder on a host. After editing a CSV file run `python -I tools/build_data.py` from the project folder (see "Data model" below).

## Files

| File | Purpose |
|---|---|
| `pages/progress/progress.html`, `progress.js` | My progress page: tick completed courses, plan terms, see progress and credit points. `progress.js` keeps the page's state and draws it; it contains no degree rules. |
| `pages/courses/courses.html`, `courses.js` | Course list page: every course with its offering per term (read-only). |
| `pages/sequence/sequence.html`, `sequence.js` | Course sequence page: the recommended order from semester 1 to 8, with completed courses highlighted from saved progress. |
| `pages/programs/programs.html`, `programs.js` | The first page: the student chooses a program. Every other page redirects here until a program is chosen. |
| `shared/css/style.css` | Appearance: RMIT colours (red `#e60028`, navy `#000054`) in `:root`, plus a compact print layout for the one-page PDF. |
| `shared/fonts/` | The RMIT brand font Museo RMIT VN (Light 300, Medium 500, Bold 700, `.otf`), loaded by `@font-face` in `shared/css/style.css` and used for headings only; body text is Helvetica / Arial. |
| `shared/icons/`, `favicon.ico` | Browser and home-screen icons. |
| `shared/js/i18n.js`, `i18n-vi.js` | English / Vietnamese. `i18n.js` adds the **EN / VI** switch under the app title, remembers the choice in the browser (`course-planner.lang`; first visit follows the browser language) and translates the page; `i18n-vi.js` holds the Vietnamese wording. The English text in the code is the key: scripts show text through `tr('English text', { placeholders })`, and the fixed text of the HTML pages is matched against the same list. A missing entry simply stays in English. Course codes, course names and major/minor names are not translated. When you add or change wording, add the same English text with its Vietnamese to `i18n-vi.js`. Both files load first on every page. |
| `shared/js/nav.js` | Shared by the pages with a header menu. It measures the header and folds it only when it does not fit on one line: first the action buttons (PDF, export, import, restart) move into a **Menu** drop-down while the page links stay, then on narrower screens the page links move into the Menu too. Without JavaScript the header simply wraps. |
| `shared/js/ui.js` | Shared by every page: small page helpers, course chips and filters, and reading/saving the student's progress in the browser. |
| `shared/js/logic.js` | The degree rules as pure functions (no page code), so they can be tested in Node. |
| `data/*.csv` | The data tables (see "Data model" below). They are the only place to edit data. |
| `data/data.js` | Built by `tools/build_data.py` from the CSV tables; defines `window.PROGRAMS` (one entry per program, in `programs.csv` order) and `window.EQUIVALENCES`. Do not edit it by hand. |
| `tools/build_data.py` | Checks the CSV tables and writes `data/data.js`. Uses only the Python standard library. |
| `data/schema.sql`, `tools/build_sqlite.py`, `data/course_planner.db` | The same data as a SQLite database (see "SQLite database" below). Not used by the app yet. |
| `data/source/` | Reference material the data was first taken from (course list workbooks, handbook text of majors and minors). Not read by the app or the build script. |

Every page loads, in this order: `shared/js/i18n-vi.js`, `shared/js/i18n.js`, `shared/js/nav.js`, the `data/` files, `shared/js/logic.js`, `shared/js/ui.js`, then its own script (the program chooser and All courses pages load fewer).

The data files are JavaScript rather than JSON because browsers block loading a local JSON file when a page is opened directly from disk.

## The degree rule it models

- Complete all core courses (Core, STEM Future Tech, Capstone: 14 courses).
- Complete 8 elective courses in one of four ways:
  1. 1 major (8 courses)
  2. 2 minors (4 + 4)
  3. 1 minor + 4 program options or university electives
  4. 4 program options + 4 university electives
- A *program option* is a course from the program's major/minor lists. A *university elective* is any course from other RMIT programs. These are not in the data, so the student types how many they have completed.

## How it works

**One record per course.** Each of the 53 courses is stored once with a list of the groups (majors/minors) it belongs to. Ticking a course once counts it everywhere, which is the main limitation the Excel version had.

**State.** `{ done: [course ids], uni: number, plan: { course id: term } }`. It is saved in the browser's localStorage, so it stays on that student's browser only.

**Rules in `logic.js`:**
- A core course cannot also fill an elective slot (for example Cloud Foundations is Core and also listed in the Cloud Computing minor).
- Program options are counted as distinct courses, however many groups list them.
- Two minors are accepted only if each is complete and the two together have at least 8 different courses, since a shared course can be used once.
- Pathway checks: (1) any major complete; (2) two minors as above; (3) a minor complete and (distinct program options − 4) + university electives ≥ 4; (4) at least 4 program options and 4 university electives.
- Planning check per course: OK, Cancelled, Not offered, Not in schedule, No schedule yet, or Already completed.

## Using the app

The header menu switches between **My progress** and **Course list**.

1. Tick **Completed** on each finished course. **Shift+click** a second tick box to tick (or untick) every course between it and the last box you clicked; the list order follows the current search and filter. The left panel updates: core courses, the four pathways, per-major/minor progress, and credit points.
2. Enter the number of university electives completed.
3. Use the search box and filter (all, not completed, offered next term, core, or a single major/minor) to find courses.
4. Pick a term in **Plan for…** to check the course is offered. The Semester plan section shows courses, credits and problems per term.
5. **Download PDF report** opens the print dialog with a one-page report (name, date, progress, completed courses, semester plan); choose "Save as PDF". Type your name in the box under the header first.
6. **Export progress** saves a JSON file; **Import** loads it back (for another computer or a backup). **Restart planner** (on both My progress and Course sequence) clears everything: ticks, plans, name, starting term, breaks, major/minors and chosen courses.

### Course list page

Open **Course list** to browse all courses with their type, credits, majors/minors and a column per term showing Offered, Not offered or Cancelled. Search by code or name, filter by core, elective or a single major/minor, or show only courses offered in a chosen term. It does not change the student's progress. A **Prerequisites** column shows the enforced requisites we could confirm, and otherwise tells the student to check the RMIT Course Handbook (with a link). The handbook only flags that a course has a requisite and does not name it, and the RMIT course pages describe City-campus and older versions, so only clear cases are recorded. They are the `prereq_text`, `prereq_source` and `prereq_note` columns of `data/courses.csv`, so every program that uses a course shows the same requisites. Paste the handbook's "Enforced Course Requisites" text into `prereq_text` (SGS codes), leave it empty when none are listed, and run `tools/build_data.py`. A note containing the word "confirm" shows a "to confirm" tag.

### Course sequence page

Shows the program plan guide: each core course in its recommended semester, plus the eight open "Combination course" slots (filled in order as the student completes program options or university electives). The order lives in `data/sequence.csv` (for BP162VI23 copied from `ProgramStructure-BP162VI23.pdf`).

The order is stable but the dates are flexible. The program data only knows relative semesters 1 to 8. The page converts them into real terms from a **Starting term** dropdown (three terms a year, via `Logic.termFor` in `logic.js`), and a student can add a **break** before any semester to push the rest back one term. The starting term and breaks are saved with the student's progress (`start` and `breaks`), so they come back on the next visit and travel with an exported file. Terms with no schedule data show "No schedule yet".

The page also has **Major**, **Minor 1** and **Minor 2** dropdowns. Choosing a major (8 courses) or one or two minors (4 each) fills the combination boxes with suggested courses from that group: mandatory courses first, then the group's own order, skipping core courses and repeats. With one minor, the other four boxes stay open. The choices are saved as `major` and `minors`. Suggestions are only a starting order; prerequisites are not checked.

The **Pick courses** panel (right side, below on phones) lists every elective course with search and a filter (all, my major/minors, or one group). Click a course to select it; **Shift+click** selects a range and **Ctrl/Cmd+click** adds or removes one. Drag the selection onto a combination box, or press **Add to boxes**: the courses fill successive boxes, starting at the box you drop on or click (replacing what is there), otherwise the open boxes in order. A single course can still be dragged onto any combination box, or placed by clicking a box and pressing **Add** (with no box selected, Add uses the first open one). A **University elective** card can be added any number of times. The × on a box removes its course, and **Reset my choices** returns to the suggestions. Courses the student has already completed, and the university electives count from My progress, fill any boxes left open. Choosing a major or minors overrides the boxes: it clears earlier hand-picked courses and fills them with that group's courses (swap any afterwards). Hand-picked boxes are saved as `slots` (8 entries: empty = follow the suggestion, `none` = left empty, `UNI`, or a course code). A new intake needs no data change, only a different starting term.

## Data model

The data is four main tables plus two small helper tables, all in `data/`. Each table is a CSV file with one header row; open it in Excel and save it as **CSV UTF-8**, or edit it as text.

| Table | One row per | Columns |
|---|---|---|
| `programs.csv` | program | `code`, `title`, `display_name` (shown in the header), `ruleset` (which graduation rule in `logic.js`: `electives8`, `streams`, `techoptions`, `cs`), `credits`, `max_uni_electives`, `terms` (space-separated), `option_name`, `handbook_url`, the `label_*` texts of the progress cards, `summary`, `sequence_note` |
| `courses.csv` | course code, shared by every program | `code`, `name`, `credits`, `hanoi_code`, `code_to_confirm` (yes when the code is not final), `prereq_text`, `prereq_source`, `prereq_note` |
| `offerings.csv` | course and term | `course`, `term` (for example 2026-3), `status`: `Yes`, `Yes - Online`, `Cancelled` or `No`. A course with no rows shows "No schedule yet" |
| `specialties.csv` | role of a course in a program | `program`, `course`, `type`, `group`, `group_order`, `mandatory` (see below) |
| `specialty_groups.csv` | major or minor of a program | `program`, `id` (for example `minor:cloud-computing`), `type` (`major` or `minor`), `name`, `need` (courses needed), `rule` (handbook wording), `cs_group` (yes for the CS majors/minors of BP094) |
| `sequence.csv` | semester of a program's study plan | `program`, `year`, `semester`, `courses` (space-separated codes), `open` (number of free boxes), `slots` (box labels separated by `;`, `[stream]` marks a box filled from the student's major/minor/stream) |
| `equivalences.csv` | replaced / equivalent course | see "Yearly changes" below |

**Specialty types** (`specialties.csv`, column `type`). A course can have several rows in one program, for example COSC2174 in BP162VI23 is `core`, a member of `major:cyber-security` and of `minor:cyber-assurance`.

| `type` | Meaning | `group` column |
|---|---|---|
| `core` | must be completed | `Core`, `Capstone` or `STEM Future Tech` (the label shown) |
| `major`, `minor` | member of a major or minor | the `id` from `specialty_groups.csv`; `group_order` = its place in the handbook list (suggestions follow it); `mandatory` = yes if the major/minor requires it |
| `program_elective` | in one of the program's option lists | the list: `it` and `general` (BP162OPVI), `tech` (BH120), `progopt` (BP094VRI) |
| `university_elective` | one of the placeholder boxes `UELEC1` to `UELEC4` the student ticks for a course taken in another school | empty |

A program's course list follows the order of its first row in `specialties.csv`.

**Typical changes**

- *New course:* add a row to `courses.csv`, then a row per role in `specialties.csv` for each program that uses it, and its terms to `offerings.csv`.
- *New term's schedule:* add rows to `offerings.csv` and the term to `terms` in `programs.csv`; roll `planTerms` in `logic.js` forward (its first entry is what "offered next term" uses).
- *New program or edition:* add a row to `programs.csv`, its majors/minors to `specialty_groups.csv`, its courses to `specialties.csv` (existing courses are reused, only new ones go into `courses.csv`), its study plan to `sequence.csv`, and rows for `UELEC1` to `UELEC4` as `university_elective`. Use an existing `ruleset`, or add a new rule set to `logic.js`.

Then run, from the project folder:

```
python -I tools/build_data.py
```

It checks every row first (unknown program, course or major/minor, wrong type, a number that is not a number, a course listed twice) and writes `data/data.js` only when all is well; otherwise it lists each problem with its file and row. Refresh the page afterwards (Ctrl+F5 if the browser shows the old data).

For a new academic year, also check:
- Saved progress is keyed by course code, so a renamed, recoded or removed course loses its tick. Keep a code map or ask students to export first.
- Use a separate folder per cohort if program versions differ, and link the data files with `?v=2027` so browsers don't serve a cached copy.
- Review the assumptions below, since the pathway rules are written in `logic.js`, not in the data.

## SQLite database

`data/course_planner.db` holds the same data as the CSV tables, as a SQLite database, ready for a future backend (shared data, admin screens, reports). The web app does not use it yet: the CSV tables stay the place to edit data, and the database is rebuilt from them:

```
python -I tools/build_sqlite.py
```

The schema is in `data/schema.sql`:

| Table | Holds | Key |
|---|---|---|
| `program`, `program_term` | programs and the terms each plans with | `code`; `(program_code, term)` |
| `course` | courses, shared by every program | `code` |
| `offering` | a course run in a term, `status` Yes / Yes - Online / Cancelled / No | `(course_code, term)` |
| `specialty_group` | majors and minors of a program | `(program_code, id)` |
| `specialty` | what a course is in a program; `category` for core, `group_id` for major/minor, `option_list` for program electives | `id`; one row per role |
| `sequence_semester`, `sequence_course`, `sequence_slot` | the recommended study order, its courses and its open boxes | `(program_code, semester[, position])` |
| `equivalence` | replaced / equivalent courses | `id` |

The database enforces the rules itself: foreign keys (a specialty must name an existing program, course and major/minor), allowed values (`type`, `status`, `ruleset`), one core row per course and program, and a trigger that keeps a `minor` row from pointing at a major. Connections must run `PRAGMA foreign_keys = ON;` for the foreign keys to apply (SQLite leaves them off by default).

Views for reading: `v_program_course` (each course of a program with its roles on one line), `v_group_member` (members of each major/minor in handbook order), `v_course_usage` (which programs use a course, and as what) and `v_program_offering` (offerings of each program's courses). Open the file with any SQLite tool, for example DB Browser for SQLite or `sqlite3 data/course_planner.db`.

## Assumptions and limits

- Elective credits are assumed to be 12 each (Studio core courses 24); university electives count 12 each (`uniCredits` in `logic.js`).
- Offering data covers 2026-3 at Saigon South only. Later terms show "No schedule yet".
- Majors and minors come from the handbook text in `data/source/` (the `major-*.txt` and `minor-*.txt` files). Courses the handbook lists with no 2026 sessions (for example Developing Blockchain Applications) show as not offered. Where the schedule file and the handbook disagree on terms (so far only Principles of Psychology), the schedule file is used.
- The handbook says the Enterprise Systems Development minor is 36 credit points (3 courses), but every other minor is 48 and the degree needs 96 elective points, so its `need` in `specialty_groups.csv` is 4 until that is confirmed. Change it to 3 to follow the handbook.
- A core course is assumed not to count toward a minor. Change `electiveDone` in `logic.js` if the rule allows it.
- Progress lives in each student's own browser; there are no accounts and no shared records.
- Tested in headless Chromium only; not yet checked on phones or other browsers.

## Ideas for extending it

- A "target group" view listing the remaining courses of a chosen major or minor with their availability.
- More terms and the Hanoi campus (`courses.csv` already has a `hanoi_code` column).
- Automated tests for `logic.js` using Node (it exports `Logic` and `CONFIG`).


## Several programs

The student chooses a program on `pages/programs/programs.html`; the choice is kept in the browser (`course-planner.program`) and shown in each page's header. **Program plan** in the menu returns to the chooser. Progress is saved per program (`course-planner.v1` for BP162VI23, `course-planner.v1.BP162OPVI` for the other), so switching never loses ticks.

Each program file carries its own `ruleset`, labels, credit total, handbook link, sequence and offering schedule:

- `electives8` (BP162VI23): the original rules, with a major or minors.
- `streams` (BP162OPVI): 13 core courses (11 electives, 288 credit points). Route A is 3 IT / Advanced IT options + one minor stream (4 courses) + 2 general options; Route B is 7 IT / Advanced IT options + 2 general options; both need 2 university electives. A course counts once, so a course that is both an IT option and a stream course fills only one place (this is checked with a small matching routine in `logic.js`). The handbook lists the same 14 courses as IT options and Advanced IT options, so they are one list.

- `techoptions` (BH120, Bachelor of Engineering (Software Engineering)(Honours)): 26 core courses, 4 technical options from a list of 25, and 2 university electives, 384 credit points over four years (11 semesters). It has no majors or minors, so the sequence page hides those choices.

To add another program, add its rows to the CSV tables (see "Data model" above) and run `tools/build_data.py`; add its rule set to `logic.js` if it needs a new one.

### BP162OPVI assumptions to check

- No program plan guide was available, so the sequence is a suggestion: three courses a semester, shaped by the earlier BP162OPVI planning workbook.
- Web Programming and Electronic Commerce and Enterprise Systems had no course code in the handbook text; they use `WEBPROG-TBC` and `ECES-TBC` until the real codes are known.
- Courses with no teaching period in the handbook show as not in the schedule.
- Prerequisites are not recorded yet, so the course list links to the handbook.

### BH120 assumptions to check

- The program code is written as `BH120`; use the handbook's full code (with its campus suffix) in `programs.csv` if it differs, and fix `handbook_url` there too.
- No program plan guide was available, so the sequence is a suggestion (three courses a semester). Object-Oriented Programming has no teaching period in the handbook text.
- Distributed Systems and Electronic Commerce and Enterprise Systems had no course code, so they use `DISTSYS-TBC` and `ECES-TBC`.
- Technical options beyond four, and any university elective count above two, are not counted towards credit points.

### BH120VRI23 (new edition of BH120)

Same 26 core courses count and 2 university electives, but the 4 technical options become 4 minor courses, taken from one minor or from any minors (so the app accepts any 4 minor courses). The minors are the 8 minors of BP162VI23, with their own rows in `specialty_groups.csv` and `specialties.csv` (change both programs when a minor changes). A minor course that is a core course in this edition (for example Full Stack Development) is dropped from the minor, because a core course cannot count twice. The handbook says each minor's courses must be done in the listed order; the app shows suggestions in that order but does not enforce it. Majors are not offered, because the program summary lists only minors.

Assumptions: Software Requirements Engineering and Usability Engineering have no code in the handbook text (`SREQ-TBC`, `USABEN-TBC`); the sequence order is a suggestion; Digital Economy has no published course list in the handbook text, as in BP162VI23.

### BP094VRI and BP094VH (Bachelor of Computer Science, Saigon South and Hanoi)

BP094VRI was called BP094 in earlier versions; progress saved under BP094 moves to BP094VRI the next time the program chooser opens. BP094VH (Hanoi) has the core courses and sequence from its program plan guide; its majors, minors and program options have no Hanoi course lists yet.


Taken from the handbook program guide (`p5_code=BP094VRI`) and the RMIT Vietnam program page. It uses the `cs` rule set: 13 core courses (180 credit points, including two 24-point studios), 1 Year Two **program option** (Software Engineering: Process and Tools, Artificial Intelligence or Machine Learning), and 8 combination courses, 288 credit points in total. The combinations are:

1. 1 major (Advanced Computer Science, Cyber Security or Enterprise Systems Development).
2. 1 CS minor + 1 more minor (a CS minor or Digital Economy / Entrepreneurship).
3. 1 CS minor + 4 CS options or university electives (the handbook's combinations 3 and 4, merged as on the program page).
4. 4 CS options + 4 university electives.

A *CS option* is any course in a CS major or CS minor (groups with `cs: true`); the two cross-disciplinary minors are not CS options. Every path also needs the program option, which is a place of its own, so a course used as the program option does not also count towards a major or minor. Courses shared with other programs reuse their names, prerequisites and 2026 SGS offering from those files.

A group's `mandatory` courses now get places of their own in the study-path matching (in every program). The ESD minor in BP094 requires Further Programming and Full Stack Development, because Full Stack Development is not a BP094 core course.

Assumptions to check:
- Combination 2 is read as a second complete minor, not as 4 loose courses from any minors.
- The Data Science, Enterprise Systems Development, Cyber Assurance and cross-disciplinary minor lists were read from the handbook page summary rather than its verbatim text. Confirm them against the handbook.
- Java Programming Studio, C++ Programming Bootcamp and Studio, Mathematics for Computing 1, Essentials of Computing, Operating Systems Principles and Intelligent Decision Making have no 2026 offering data.
- Hanoi codes (`hn`) are filled only for courses already known from BP162VI23.

## Yearly changes: replaced and equivalent courses

Each edition is its own program (its own rows in the CSV tables), so last year's students keep working on the old edition. Two things help with courses that change:

- **Copy progress to another edition.** On the program chooser, a program card shows "Copy my progress from another program" when another program has ticked courses. Courses with the same code match automatically; the rest match through the table below. The app lists every course it could not match before copying, and it never overwrites: ticks are added to what the target program already has.
- **Equivalence table.** Edit `data/equivalences.csv` (columns `from_program,from_code,to_program,to_code,note`; lines starting with `#` are ignored) and run `python -I tools/build_data.py`. A row between two different programs says "completed here counts as that there" when copying. A row where both programs are the same says the two courses are interchangeable inside that program, so completing `from_code` also counts for `to_code` in progress and credit points (add the row twice for two-way). The table is empty at the moment, because no real replacements have been confirmed.

New edition checklist: add the edition to the CSV tables (copy the previous edition's rows in `specialties.csv`, `specialty_groups.csv` and `sequence.csv` and change the program code and the courses), add rows to `equivalences.csv` for renamed or recoded courses, and run `tools/build_data.py`.

## Fresh start and saving on each student's browser

Nothing is stored on a server. Progress is saved in the student's own browser (localStorage) after every change, and once more when the page is closed, with a "last saved" time.

Every new browser session (a newly opened tab or window) starts on the program chooser, whatever any earlier visitor chose. If the browser holds saved progress, a "Welcome back" box lists it and asks the student to **Continue my progress** or **Start fresh** (which erases the saved progress in that browser after a confirmation). This keeps a shared lab computer from showing the previous student's data. Moving between pages in the same tab does not ask again. A browser that blocks storage simply starts fresh each time, so students there should use Export progress and Import.

## Study path and course roles

On My progress, the **Study path** card lets the student choose how they will finish the electives, and the completion check then tests that path only (without a choice, any valid path counts, as before):

- BP162VI23: 1 major, 2 minors, 1 minor + 4 program options or university electives, or 4 program options + 4 university electives (the minors and major are chosen in the card).
- BP162OPVI: the minor stream route (3 IT options + 4 stream courses + 2 general options) or the IT route (7 IT options + 2 general options); both also need 2 university electives.
- BH120: 4 technical options + 2 university electives.
- BH120VRI23: 4 courses from one minor, or 4 courses from any minors, + 2 university electives.

Each completed elective plays one **role** in the chosen path (for example "counts as Minor: Cloud Computing" or "Program option"). The app assigns roles automatically by finding the placement that fills the most places, so a course listed in several groups goes where it is needed. In the course list, a completed elective gets a dropdown where the student can set its role ("Counts as ...") or choose "Do not count". Courses that could not be placed are listed as completed but not counted. Choosing a different path or group resets the roles to automatic. The path, groups and role choices are saved with the progress and exported with it (`path`, `pathGroups`, `roles`). The paths are defined in `pathDefs` in `logic.js`.

## University electives

University electives are courses from other schools, and the list changes, so each program has four placeholder courses, **University elective 1 to 4** (codes `UELEC1` to `UELEC4`, 12 credit points each). The student ticks one for each university elective taken; the number of ticked placeholders is the count the progress check, credit points and study paths use. The old typed number was removed; an older saved number is converted into ticked placeholders. They can also be placed in the sequence boxes like any other course. They have no offering data ("offered by other schools"). They are ordinary rows: `UELEC1` to `UELEC4` in `courses.csv`, and a `university_elective` row in `specialties.csv` for each program. Four is enough for every current path (the most any needs is four).

### Choosing a role for each course

Every completed elective has a role dropdown in the course list on My progress, whether or not a study path is chosen. With no path chosen, it lists every role the course can play in the program (each major or minor that lists it, "Program option" or "Minor course (any minor)", and the IT, general or technical option lists) plus "Do not count". The app then finds the path and groups that fit the courses and role choices best and shows it as "Best fit so far" at the top of the Study path card; once any role is set, the elective check follows that best fit, so "Do not count" takes the course out of the check. Choosing a path yourself restricts the dropdown to that path's roles.

Any completed non-core course can also be set to **Counts as University elective** in its role dropdown. It then leaves the major, minor and option places and adds one university elective (12 credit points) to the count, next to any University elective 1-4 placeholders that are ticked. This is how a course that does not fit the chosen path, such as a major-only course on a minors path, can still count. Core courses cannot be counted this way.

### Manual data change: Further Programming in the Enterprise Systems Development minor

On request, COSC2440 Further Programming was added (first in the list) to the Enterprise Systems Development minor in the data (its rows in `specialties.csv` for BP162VI23 and BH120VRI23), although the handbook text pasted for that minor did not list it; it is also a prerequisite of COSC2101, which is in the same minor.
