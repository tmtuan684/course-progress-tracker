# SSET IT & SE & CS Study Plan (RMIT Saigon South: BP162VI23, BP162OPVI, BH120, BH120VRI23 and BP094)

A small web app where a student ticks completed courses, sees progress toward the degree, and plans courses for upcoming semesters. It is plain HTML, CSS and JavaScript with no framework, no build step and no server. It does the same job as `Course_List.xlsx`, but handles course-selection rules that were awkward in Excel.

## Run it

Keep the folder structure as it is and double-click `index.html` at the top (it opens the My progress page, which sends a new visitor to the program chooser). To share it with students, upload the site (everything except `tools/`, `data/source/` and `README.md`) to any static host (GitHub Pages, Netlify, a university web space). Link or embed (for example an iframe in Canvas) the top `index.html`; it keeps `?program=...`, so `index.html?program=BH120` still works.

## Folders

```
index.html            entry point: forwards to pages/progress/progress.html (keeps ?program=...)
favicon.ico
pages/                one folder per page: its HTML and its own script
  programs/           programs.html, programs.js     choose a program (first page)
  progress/           progress.html, progress.js     My progress
  courses/            courses.html, courses.js       Course list and offering
  sequence/           sequence.html, sequence.js     Course sequence
  allcourses/         allcourses.html, allcourses.js All courses across programs
shared/               used by every page
  css/style.css
  js/                 i18n-vi.js, i18n.js, nav.js, logic.js, ui.js
  fonts/, icons/
data/                 data the pages load
  programs/*.js       one file per program (adds itself to window.PROGRAMS)
  equivalences.js     replaced / equivalent courses across programs
  source/             inputs for the generators (Excel lists, handbook text, CSV); not loaded by the site
tools/                Python generators that rebuild data/*.js; not needed to run the site
```

Pages refer to everything with relative paths (`../../shared/...`, `../../data/...`, `../courses/courses.html`), so the site works from disk and from any sub-folder on a host. Run the generators from the project folder, for example `python3 -I tools/make_bp094.py data/programs/bp094.js`.

## Files

| File | Purpose |
|---|---|
| `pages/progress/progress.html`, `progress.js` | My progress page: tick completed courses, plan terms, see progress and credit points. `progress.js` keeps the page's state and draws it; it contains no degree rules. |
| `pages/courses/courses.html`, `courses.js` | Course list page: every course with its offering per term (read-only). |
| `pages/sequence/sequence.html`, `sequence.js` | Course sequence page: the recommended order from semester 1 to 8, with completed courses highlighted from saved progress. |
| `pages/allcourses/allcourses.html`, `allcourses.js` | All courses page: every course across the programs once, with the programs and roles that use it and its 2026 offering. |
| `pages/programs/programs.html`, `programs.js` | The first page: the student chooses a program. Every other page redirects here until a program is chosen. |
| `shared/css/style.css` | Appearance: RMIT colours (red `#e60028`, navy `#000054`) in `:root`, plus a compact print layout for the one-page PDF. |
| `shared/fonts/` | The RMIT brand font Museo RMIT VN (Light 300, Medium 500, Bold 700, `.otf`), loaded by `@font-face` in `shared/css/style.css` and used for headings only; body text is Helvetica / Arial. |
| `shared/icons/`, `favicon.ico` | Browser and home-screen icons. |
| `shared/js/i18n.js`, `i18n-vi.js` | English / Vietnamese. `i18n.js` adds the **EN / VI** switch under the app title, remembers the choice in the browser (`course-planner.lang`; first visit follows the browser language) and translates the page; `i18n-vi.js` holds the Vietnamese wording. The English text in the code is the key: scripts show text through `tr('English text', { placeholders })`, and the fixed text of the HTML pages is matched against the same list. A missing entry simply stays in English. Course codes, course names and major/minor names are not translated. When you add or change wording, add the same English text with its Vietnamese to `i18n-vi.js`. Both files load first on every page. |
| `shared/js/nav.js` | Shared by the pages with a header menu. It measures the header and folds it only when it does not fit on one line: first the action buttons (PDF, export, import, restart) move into a **Menu** drop-down while the page links stay, then on narrower screens the page links move into the Menu too. Without JavaScript the header simply wraps. |
| `shared/js/ui.js` | Shared by every page: small page helpers, course chips and filters, and reading/saving the student's progress in the browser. |
| `shared/js/logic.js` | The degree rules as pure functions (no page code), so they can be tested in Node. |
| `data/programs/*.js` | One data file per program (`bp162vi23.js`, `bp162opvi.js`, `bh120.js`, `bh120vri23.js`, `bp094.js`), each adding itself to `window.PROGRAMS`. |
| `data/equivalences.js` | Built from `data/source/equivalences.csv` by `tools/make_equivalences.py`. |
| `tools/make_data.py` | Regenerates `data/programs/bp162vi23.js` from `data/source/Course_List.xlsx` and the handbook text (needs `openpyxl`). |
| `tools/make_opvi.py`, `make_bh120.py`, `make_bh120vri23.py`, `make_bp094.py` | Regenerate `data/programs/bp162opvi.js`, `bh120.js`, `bh120vri23.js` and `bp094.js` from the course lists written inside them. |
| `tools/add_uni_electives.py` | Adds the University elective 1 to 4 placeholders to every `data/programs/*.js` (run after the generators). |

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

Open **Course list** to browse all courses with their type, credits, majors/minors and a column per term showing Offered, Not offered or Cancelled. Search by code or name, filter by core, elective or a single major/minor, or show only courses offered in a chosen term. It does not change the student's progress. A **Prerequisites** column shows the enforced requisites we could confirm, and otherwise tells the student to check the RMIT Course Handbook (with a link). The handbook only flags that a course has a requisite and does not name it, and the RMIT course pages describe City-campus and older versions, so only clear cases are recorded. They come from `data/source/prerequisites.csv` (columns: `code`, `requisites`, `source`, `note`), which `make_data.py` reads into `data/programs/bp162vi23.js`. Paste the handbook's "Enforced Course Requisites" text into the `requisites` column (SGS codes), leave it empty when none are listed, and rerun `make_data.py`. A note containing the word "confirm" shows a "to confirm" tag.

### Course sequence page

Shows the program plan guide: each core course in its recommended semester, plus the eight open "Combination course" slots (filled in order as the student completes program options or university electives). The order lives in the `SEQUENCE` list in `tools/make_data.py` (copied from `ProgramStructure-BP162VI23.pdf`), which writes it into `data/programs/bp162vi23.js` as `sequence`. Prerequisites are not stored yet.

The order is stable but the dates are flexible. The program data only knows relative semesters 1 to 8. The page converts them into real terms from a **Starting term** dropdown (three terms a year, via `Logic.termFor` in `logic.js`), and a student can add a **break** before any semester to push the rest back one term. The starting term and breaks are saved with the student's progress (`start` and `breaks`), so they come back on the next visit and travel with an exported file. Terms with no schedule data show "No schedule yet".

The page also has **Major**, **Minor 1** and **Minor 2** dropdowns. Choosing a major (8 courses) or one or two minors (4 each) fills the combination boxes with suggested courses from that group: mandatory courses first, then the group's own order, skipping core courses and repeats. With one minor, the other four boxes stay open. The choices are saved as `major` and `minors`. Suggestions are only a starting order; prerequisites are not checked.

The **Pick courses** panel (right side, below on phones) lists every elective course with search and a filter (all, my major/minors, or one group). Click a course to select it; **Shift+click** selects a range and **Ctrl/Cmd+click** adds or removes one. Drag the selection onto a combination box, or press **Add to boxes**: the courses fill successive boxes, starting at the box you drop on or click (replacing what is there), otherwise the open boxes in order. A single course can still be dragged onto any combination box, or placed by clicking a box and pressing **Add** (with no box selected, Add uses the first open one). A **University elective** card can be added any number of times. The × on a box removes its course, and **Reset my choices** returns to the suggestions. Courses the student has already completed, and the university electives count from My progress, fill any boxes left open. Choosing a major or minors overrides the boxes: it clears earlier hand-picked courses and fills them with that group's courses (swap any afterwards). Hand-picked boxes are saved as `slots` (8 entries: empty = follow the suggestion, `none` = left empty, `UNI`, or a course code). A new intake needs no data change, only a different starting term.

## Updating the data

Majors and minors come from the handbook text. Each major or minor has its own file in `data/source/` (the `major-*.txt` and `minor-*.txt` files). To update one, paste the handbook page text into its file (the first line must read `Major: <name>` or `Minor: <name>`); the credit points, courses and 2026 teaching periods are read from it. The core courses and the offering schedule still come from `Course_List.xlsx`.

1. Update the files in `data/source/` (the `major-*.txt` and `minor-*.txt` files) and, if needed, `data/source/Course_List.xlsx`.
2. From this folder run: `python3 -I tools/make_data.py data/source/Course_List.xlsx data/programs/bp162vi23.js`
3. Refresh the page.

To add a planning term, add it to `planTerms` in `logic.js` and make sure the schedule sheet has a matching column. The first entry in `planTerms` is also what "offered next term" uses, so roll it forward each term.

For a new academic year, also check:
- `make_data.py` expects a sheet named "Offering Schedule 2026" with three term columns (E to G); change it if the sheet name or number of terms differs.
- Saved progress is keyed by course code, so a renamed, recoded or removed course loses its tick. Keep a code map or ask students to export first.
- Use a separate folder per cohort if program versions differ, and link the data files with `?v=2027` so browsers don't serve a cached copy.
- Review the assumptions below, since the pathway rules are written in `logic.js`, not in the data.

## Assumptions and limits

- Elective credits are assumed to be 12 each (Studio core courses 24); university electives count 12 each (`uniCredits` in `logic.js`).
- Offering data covers 2026-3 at Saigon South only. Later terms show "No schedule yet".
- Majors and minors come from the handbook text in `data/source/` (the `major-*.txt` and `minor-*.txt` files). Courses the handbook lists with no 2026 sessions (for example Developing Blockchain Applications) show as not offered. Where the schedule file and the handbook disagree on terms (so far only Principles of Psychology), the schedule file is used.
- The handbook says the Enterprise Systems Development minor is 36 credit points (3 courses), but every other minor is 48 and the degree needs 96 elective points, so `NEED_OVERRIDE` in `make_data.py` keeps it at 4 courses until that is confirmed. Remove that line to follow the handbook.
- A core course is assumed not to count toward a minor. Change `electiveDone` in `logic.js` if the rule allows it.
- Progress lives in each student's own browser; there are no accounts and no shared records.
- Tested in headless Chromium only; not yet checked on phones or other browsers.

## Ideas for extending it

- A "target group" view listing the remaining courses of a chosen major or minor with their availability.
- More terms and the Hanoi campus (change which code column `make_data.py` reads).
- Automated tests for `logic.js` using Node (it exports `Logic` and `CONFIG`).


## Several programs

The student chooses a program on `pages/programs/programs.html`; the choice is kept in the browser (`course-planner.program`) and shown in each page's header. **Program plan** in the menu returns to the chooser. Progress is saved per program (`course-planner.v1` for BP162VI23, `course-planner.v1.BP162OPVI` for the other), so switching never loses ticks.

Each program file carries its own `ruleset`, labels, credit total, handbook link, sequence and offering schedule:

- `electives8` (BP162VI23): the original rules, with a major or minors.
- `streams` (BP162OPVI): 13 core courses (11 electives, 288 credit points). Route A is 3 IT / Advanced IT options + one minor stream (4 courses) + 2 general options; Route B is 7 IT / Advanced IT options + 2 general options; both need 2 university electives. A course counts once, so a course that is both an IT option and a stream course fills only one place (this is checked with a small matching routine in `logic.js`). The handbook lists the same 14 courses as IT options and Advanced IT options, so they are one list.

- `techoptions` (BH120, Bachelor of Engineering (Software Engineering)(Honours)): 26 core courses, 4 technical options from a list of 25, and 2 university electives, 384 credit points over four years (11 semesters). It has no majors or minors, so the sequence page hides those choices.

To add another program, create `data/programs/<code>.js` the same way (copy `tools/make_opvi.py` and edit the lists), load it in the three page files and `programs.html`, and add its rule set to `logic.js` if it needs a new one.

### BP162OPVI assumptions to check

- No program plan guide was available, so the sequence is a suggestion: three courses a semester, shaped by the earlier BP162OPVI planning workbook.
- Web Programming and Electronic Commerce and Enterprise Systems had no course code in the handbook text; they use `WEBPROG-TBC` and `ECES-TBC` until the real codes are known.
- Courses with no teaching period in the handbook show as not in the schedule.
- Prerequisites are not recorded yet, so the course list links to the handbook.

### BH120 assumptions to check

- The program code is written as `BH120`; use the handbook's full code (with its campus suffix) in `make_bh120.py` if it differs, which also fixes the handbook link.
- No program plan guide was available, so the sequence is a suggestion (three courses a semester). Object-Oriented Programming has no teaching period in the handbook text.
- Distributed Systems and Electronic Commerce and Enterprise Systems had no course code, so they use `DISTSYS-TBC` and `ECES-TBC`.
- Technical options beyond four, and any university elective count above two, are not counted towards credit points.

### BH120VRI23 (new edition of BH120)

Same 26 core courses count and 2 university electives, but the 4 technical options become 4 minor courses, taken from one minor or from any minors (so the app accepts any 4 minor courses). The minors are the 8 minors of BP162VI23, read from `data/programs/bp162vi23.js` by `tools/make_bh120vri23.py` (run `make_data.py` first when the minors change). A minor course that is a core course in this edition (for example Full Stack Development) is dropped from the minor, because a core course cannot count twice. The handbook says each minor's courses must be done in the listed order; the app shows suggestions in that order but does not enforce it. Majors are not offered, because the program summary lists only minors.

Assumptions: Software Requirements Engineering and Usability Engineering have no code in the handbook text (`SREQ-TBC`, `USABEN-TBC`); the sequence order is a suggestion; Digital Economy has no published course list in the handbook text, as in BP162VI23.

### BP094 (Bachelor of Computer Science, Saigon South plan BP094VRI)

Built by `tools/make_bp094.py` from the handbook program guide (`p5_code=BP094VRI`) and the RMIT Vietnam program page. Run `python3 -I tools/make_bp094.py data/programs/bp094.js`, then `python3 -I tools/add_uni_electives.py`. It uses the `cs` rule set: 13 core courses (180 credit points, including two 24-point studios), 1 Year Two **program option** (Software Engineering: Process and Tools, Artificial Intelligence or Machine Learning), and 8 combination courses, 288 credit points in total. The combinations are:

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

Each edition is its own program file, so last year's students keep working on the old edition. Two things help with courses that change:

- **Copy progress to another edition.** On the program chooser, a program card shows "Copy my progress from another program" when another program has ticked courses. Courses with the same code match automatically; the rest match through the table below. The app lists every course it could not match before copying, and it never overwrites: ticks are added to what the target program already has.
- **Equivalence table.** Edit `data/source/equivalences.csv` (columns `from_program,from_code,to_program,to_code,note`; lines starting with `#` are ignored) and run `python3 -I tools/make_equivalences.py data/equivalences.js`. A row between two different programs says "completed here counts as that there" when copying. A row where both programs are the same says the two courses are interchangeable inside that program, so completing `from_code` also counts for `to_code` in progress and credit points (add the row twice for two-way). The table is empty at the moment, because no real replacements have been confirmed.

New edition checklist: copy the previous edition's generator script, change the code and the lists, add the new file to the five `<script>` blocks (the four pages and `pages/programs/programs.html`, which load `data/programs/*.js`), add rows to `equivalences.csv` for renamed or recoded courses, and regenerate.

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

University electives are courses from other schools, and the list changes, so each program has four placeholder courses, **University elective 1 to 4** (codes `UELEC1` to `UELEC4`, 12 credit points each). The student ticks one for each university elective taken; the number of ticked placeholders is the count the progress check, credit points and study paths use. The old typed number was removed; an older saved number is converted into ticked placeholders. They can also be placed in the sequence boxes like any other course. They have no offering data ("offered by other schools"). They are added by `tools/add_uni_electives.py`, which edits every `programs/*.js` file and can be run again safely; run it after the `make_*.py` scripts. Four is enough for every current path (the most any needs is four).

### Choosing a role for each course

Every completed elective has a role dropdown in the course list on My progress, whether or not a study path is chosen. With no path chosen, it lists every role the course can play in the program (each major or minor that lists it, "Program option" or "Minor course (any minor)", and the IT, general or technical option lists) plus "Do not count". The app then finds the path and groups that fit the courses and role choices best and shows it as "Best fit so far" at the top of the Study path card; once any role is set, the elective check follows that best fit, so "Do not count" takes the course out of the check. Choosing a path yourself restricts the dropdown to that path's roles.

Any completed non-core course can also be set to **Counts as University elective** in its role dropdown. It then leaves the major, minor and option places and adds one university elective (12 credit points) to the count, next to any University elective 1-4 placeholders that are ticked. This is how a course that does not fit the chosen path, such as a major-only course on a minors path, can still count. Core courses cannot be counted this way.

### Manual data change: Further Programming in the Enterprise Systems Development minor

On request, COSC2440 Further Programming was added (first in the list) to the Enterprise Systems Development minor in `data/programs/bp162vi23.js`, although the handbook text pasted for that minor did not list it; it is also a prerequisite of COSC2101, which is in the same minor. BH120VRI23 takes its minors from that file, so it has the change too. If `tools/make_data.py` is ever run again for BP162VI23, add the course to the minor there too, or the change will be lost.
