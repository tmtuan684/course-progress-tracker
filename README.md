# SSET IT & SE & CS Study Plan

A small web app for RMIT Vietnam students: tick completed courses, see progress toward the degree, and plan the coming semesters. Plain HTML, CSS and JavaScript: no framework, no build step, no server. English and Vietnamese (EN | VI switch).

Programs: **BP162VI23**, **BP162OPVI** (IT) · **BH120**, **BH120VRI23**, **BH120VH** (Software Engineering) · **BP094VRI**, **BP094VH** (Computer Science). VH = Hanoi, the others Saigon South.

## Run and share

Double-click `index.html`. To share, upload everything except `tools/`, `data/source/`, `data/*.csv`, `data/schema.sql`, `data/course_planner.db` to any static host (GitHub Pages, Netlify, an iframe in Canvas). `index.html?program=BH120VH` opens a program directly.

## Pages

| Page | What it does |
|---|---|
| Program plan (`programs.html`) | Choose a program, grouped by family. Every new browser session starts here and offers to continue or start fresh. |
| My transcript (`transcript.html`) | Load the Academic History Report PDF (read in the browser by `shared/js/pdf-text.js` and `transcript.js`, never uploaded) and tick passed courses; the ticks are the same as on My progress. Courses outside the program can fill a university elective place. |
| My progress (`progress.html`) | Tick completed courses, choose a study path, set each elective's role, plan terms, see credit points. PDF report, export/import. The side panes can be resized by dragging (`pages/progress/panes.js`). |
| Course list (`courses.html`) | All courses of the program with HN code, majors/minors, prerequisites and offering per term. |
| Course sequence (`sequence.html`) | The program plan guide by semester, from a chosen starting term, with breaks and drag-and-drop combination boxes. A fold-out **Course map** (`pages/sequence/graph.js`) draws the program, core courses, majors, minors, option lists and prerequisite arrows, as a circle ("body of knowledge"), a zoomable network of clusters (force layout, coloured by group, sized by links) or a list. **Download PDF** prints the chosen sequence on one page (print-only header with student, start, choice, finish); **Download Excel (CSV)** saves it as a UTF-8 table. |
| Guide (`guide.html`) | Short user guide. Both languages are written in the HTML; the EN \| VI switch shows one. |

## Folders

```
index.html          forwards to My progress (keeps ?program=)
*.html              the pages (programs, progress, courses, sequence, guide)
pages/<page>/       each page's script; pages/guide/img holds the guide screenshots
shared/css, js      style.css; i18n(-vi).js, nav.js, tips.js (the (i) notes), ui.js, logic.js (degree rules, no page code)
data/*.csv          the data you edit
data/data.js        built from the CSV files; the only data file the pages load
data/schema.sql, course_planner.db   the same data as SQLite (not used by the app yet)
tools/              build_data.py, build_sqlite.py, guide_shots.mjs (retakes the guide screenshots)
```

## Changing data

Edit the CSV files in `data/` (Excel: save as **CSV UTF-8**), then run from the project folder:

```
python -I tools/build_data.py      # checks every row, writes data/data.js only if all is well
python -I tools/build_sqlite.py    # optional: rebuilds data/course_planner.db
```

| Table | One row per |
|---|---|
| `programs.csv` | program: title, `ruleset`, credits, terms, labels, summary, sequence note |
| `courses.csv` | course, shared by all programs: name, credits, `hanoi_code`, prerequisites |
| `offerings.csv` | course and term: `Yes`, `Yes - Online`, `Cancelled` or `No` (no rows = "No schedule yet") |
| `specialty_groups.csv` | major or minor of a program |
| `specialties.csv` | role of a course in a program: `core`, `major`, `minor`, `program_elective`, `university_elective` |
| `sequence.csv` | semester of a program's plan: courses, number of open boxes and their labels |
| `equivalences.csv` | replaced / equivalent courses (used when copying progress between programs) |

- **New program:** add its row to `programs.csv`, its groups, its course roles (with `UELEC1`–`UELEC4` as `university_elective`) and its sequence. Only courses not yet in `courses.csv` need new rows. Reuse a `ruleset` or add one to `logic.js`.
- **New term:** add rows to `offerings.csv`, the term to `terms` in `programs.csv`, and move `planTerms` in `logic.js` forward.
- **Wording:** the English text is the key; add its Vietnamese to `shared/js/i18n-vi.js`.

## Degree rules (`ruleset`, in `shared/js/logic.js`)

| Ruleset | Programs | Electives |
|---|---|---|
| `electives8` | BP162VI23 | 8 courses: 1 major, 2 minors, 1 minor + 4 options/university electives, or 4 options + 4 university electives |
| `streams` | BP162OPVI | minor stream route or IT route, + 2 general options and 2 university electives |
| `techoptions` | BH120, BH120VRI23, BH120VH | 4 technical options (BH120) or 4 minor courses, + 2 university electives |
| `cs` | BP094VRI, BP094VH | 1 program option + 8 combination courses (major, 2 minors, CS minor + CS options or university electives) |

A course counts once. Core courses never fill an elective place. The app assigns each completed elective a role automatically; the student can override it ("Counts as …", "Do not count", "University elective").

## Saved progress

Stored per program in the student's own browser (localStorage); nothing goes to a server. Use Export/Import to move it. Progress saved under the old code BP094 moves to BP094VRI automatically.

## Known gaps

- Offerings cover Saigon South only; Hanoi programs show "No schedule yet".
- BH120VH and BP094VH have no Hanoi course lists for majors, minors or program options yet.
- Prerequisites are recorded only where confirmed; the rest link to the RMIT Course Handbook.
- Codes ending in `-TBC` (BP162OPVI, BH120) are placeholders until the real codes are known.
- The Enterprise Systems Development minor uses 4 courses (the handbook says 36 credit points) and includes COSC2440 Further Programming on request.
