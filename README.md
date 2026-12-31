# TTL

Timetable planner for KAIST, Seoul National University, Korea University, Sogang University, GIST, Inha University, Konkuk University,
Dongguk University, the University of Seoul, Pusan National University, Ewha Womans University, POSTECH, Sejong University,
UNIST, Daegu National University of Education, Kongju National University, Busan National University of Education,
Seoul National University of Education, Joongbu University, Korea University of Technology and Education,
Chuncheon National University of Education and Cheongju National University of Education, built with SvelteKit 3, Svelte 5 and
[nunui](https://www.npmjs.com/package/nunui).

`/` is the page to choose a university, and each has its planner below its own path, such as `/kaist` or `/snu`. What follows is about
KAIST's unless it says otherwise. See [Universities](#universities) for the others.

## Requirements

- Node.js 22.18 or newer, see `.node-version` (tests and the crawler load TypeScript natively)
- pnpm

## Development

```bash
pnpm install
pnpm dev          # start the dev server
pnpm test         # unit tests for src/lib and the crawler (node:test)
pnpm check        # svelte-check / TypeScript
pnpm build        # crawl KAIST's current semesters, then build
```

`pnpm build` runs `crawler_new.js` first. It probes the term in session and the next three terms (dates in Korean
time), and the terms since fall 2026 that are over, so that saved timetables and share links keep working. It saves
`static/{ko,en}/result_*.json` for each term whose catalog KAIST has published, and writes the list and the default term
to `src/lib/core/semesters.json`. The default is the latest offered term that is due and not over: spring from Dec 21 of
the year before, once the fall term is over, and summer from May 15 and fall from Aug 1, shortly before their course
registration. Winter is the default only if no other term is due; see `src/lib/core/terms.ts`.
A request that fails is repeated up to five times over about a minute, and the log says why it failed. If KAIST still does
not answer for a term, the build takes that term's courses from the live site, and the site keeps showing the time they
are from. If the live site does not answer either, a term that is over is left out, and any other term stops the build.
The numbers of the courses on OTL, which the links to it need, are saved in `static/otl.json`. If OTL does not answer, they
stay as they are in the repository. The parts of the crawler are in `crawler`.

To pin the semesters by hand, set `TTL_TERMS` (e.g. `2026_2,2026_3`) and/or `TTL_DEFAULT_TERM` when building.
Use `pnpm exec vite build` to build from the data already in the repository.

## Several timetables

A semester can have any number of timetables. The menu next to the semester switches between them and adds, copies, names
and deletes them. It also says how each one differs from the current one, and puts it beside the current one to compare
them. Editing a shared timetable makes a new one, so that nothing of the user's own is overwritten.

They are saved in the browser. The first one has the keys it always had, such as `2026_3data` for the courses and
`2026_3hue` for their colours, and the others have a number after them: `2026_3data:2`. `2026_3tables` has their order and
names, the one chosen last and the link that a shared one came from. It is left out while there is only one without a
name. Favorites and entered exam times belong to the semester. The graduation planner imports the timetable chosen last.
These are KAIST's keys. Those of any other university begin with its path, such as `snu:2026_3data`.

## Campus map

The switch on the timetable's card swaps the timetable for a map of the main campus (`src/lib/campus`). It marks the
buildings of the selected courses and of the course being pointed at in the list. Select a building to list its courses.
Courses without a building on the map, such as online ones, are listed below it. The map is redrawn from the
[campus map of OTL](https://otl.sparcs.org/campus_map.svg) as plain coordinates and loads nothing from elsewhere. A shared
timetable has no map.

## Syllabi and exam sources

Open a course's details or its exam editor to read the available parts of its syllabus in TTL.
`Lecture.plan` can contain an overview, learning objectives, assessment, textbooks and weekly topics.
The text retains its original language when no translation is available. A **Course description**
(`scope: 'course'`) comes from the curriculum. It does not specify an instructor's grading or exams.
**University sources** separately contains available documents, academic notices or the school's lookup page.
The browser does not contact those sites when reading a plan.

The public importers keep stable identifiers for Korea University, Konkuk and POSTECH. Inha supplies a print
link per section, and Yonsei publishes a booklet for selected online sections. Those links are in `Lecture.syllabus`.
The two languages share the same section identity. `Lecture.examSources` holds official notices by exam, including
notices where a section's exact slot is still unknown. A null entry in `examTimes` means that no sitting is required.
Missing information stays open for the student's own entry.

The normal import includes the following 2026 exam sources. The first four read published tables directly.

| University | Scope | Importer |
| --- | --- | --- |
| Ewha | Spring and fall general education midterms | `crawler/ewha-exams.ts` |
| GIST | Revised undergraduate midterm and final spreadsheets for fall | `crawler/gist-exams.ts` |
| Pusan | Fall mechanical engineering midterm and final room assignments | `crawler/pusan-exams.ts` |
| Sejong | Spring and fall e-learning tables on page 23 of the handbooks | `crawler/sejong-exams.ts` |
| Konkuk, POSTECH, Korea University and Inha | Explicit dates and times in individual public syllabi | `crawler/syllabus-exams.ts` |

### Updating teaching content

Coverage varies by university and semester. Some reports take several seconds per section or exist only
for a subset of courses. An import keeps the data already extracted for matching sections. The four
syllabus importers in the last row read up to 50 more reports per newly downloaded course list by default.
Set `TTL_PLAN_LIMIT` for a bounded batch on an existing catalog, or to zero for an offline plan replay.
Each university runs independently with its own cache. For example:

```sh
node crawler/import.js postech,konkuk,korea 2026_3 --syllabi
node crawler/syllabus-exams.ts inha 2026_3,2026_4
node crawler/syllabus-exams.ts korea 2026_3 node_modules/.cache/korea/syllabi --cached
```

The first two commands scan all available sections when no limit is set. Use an empty cache folder for
a complete refresh. The last example only parses previously downloaded reports. Keep raw responses local.
Review both catalogs and the small `crawler/<id>-syllabi.json` exam extracts. Regular semesters support
exam extraction. Dates without a time range and ambiguous times do not create exam blocks.

| Source | How to refresh |
| --- | --- |
| Dongguk | The public course response includes descriptions and assessment weights. |
| GIST, Pusan, UNIST | The university importers read public print viewers. Set `TTL_PLAN_LIMIT` to collect more reports. |
| Ewha, Sogang | Use `node crawler/ewha.ts 2026_3 node_modules/.cache/ewha --plans` for the visible general education page or `node crawler/sogang.ts 2026_3 node_modules/.cache/sogang --plans=10` for a batch of PDFs. |
| Yonsei | `node crawler/yonsei-plans.ts` reads the online course booklet. |
| SNU | `node crawler/snu-plans.ts 2026_3` updates LikeSNU descriptions. The selected section syllabi and corrected mathematics schedules use reviewed department publications. |
| Sejong | `python crawler/sejong-outlines.py` reads the 2026 catalog. It requires a unique course number for the exact title and credit value. |
| Cheongju | `node crawler/cje-plans.ts` reads the department descriptions. |
| Busan, Chuncheon, Daegu and Seoul National Universities of Education, Joongbu, Kongju, KOREATECH and UOS | The corresponding course importers match curriculum documents, department descriptions or course notices. |

Run the usual university importer after refreshing a separate set of descriptions or a booklet.
The Sejong, Sogang and Yonsei PDF refreshes require Python with PyMuPDF. Report viewers use the
same Playwright setup as the course search. The timetable can display collected data without either tool.

## Exam timetable

All universities have separate midterm and final views in spring and fall. A summer or winter term only
offers exams listed in that university's calendar. Dates and source links live in
`src/schools/<id>/exams.json`. Each semester has a `source` and optional `midterm` and `final` pairs
of inclusive local dates in `YYYY-MM-DD`. Use the same date twice for one day. Use `midtermNote` or
`finalNote` for a restricted calendar such as Ewha's general education midterms.
Leave dates out where no campus-wide period is published.

In an exam view, click the calendar under the count to check the source or set personal dates.
Click a course below the grid to enter its exam schedule or mark it as having no exam. Click a block
to change its time or restore the published one. The browser stores these changes by university
and semester and excludes them from shared links. Exams on different dates can share a weekday.

KAIST's catalog supplies a shared time for both exams. Other published sittings use
`examTimes.midterm` and `examTimes.final` with an exact date in `on`, the weekday in `date`
and a room if announced. SNU's fall 2026 common exams only cover specified sections.
BNUE joins final-exam workbooks to the class list by year, section, course and instructor.
DNUE's importer records the exam times and rooms from the spring and fall 2026 notices.
Check for revised notices when updating these section lists.
A period by itself never assigns class hours as exam times.

## Graduation planner

Open `/kaist/plan` from the timetable header. Choose an admission term, a home department and, if applicable,
an additional program. The planner supports 2012–2026 entry, 22 home departments, departmental minors and
double majors, five stand-alone minors, advanced and individually designed majors, and the AI and semiconductor
special majors. See [the Korean reference and source links](docs/graduation/README.md) for coverage and exceptions.

- Choose the term you took courses in and add them one after another. The term stays selected. Without a search the
  list starts with the required courses that are still missing. Search by title, course number or legacy number; matches
  that were only offered in other terms are listed below and lead to that term. In the search field, the arrow keys pick
  a result and Enter adds it. Adding a course again moves it to the current term.
- A saved timetable of the chosen term can be imported from the same place. Remove courses you did not pass. Enter
  approved exemptions and transfer credits by hand, using their transcript equivalents.
- Select a requirement to see what is missing and which courses count, and to list only courses that count towards it.
  Select one of its missing groups to list only that group. The total credit shortfall and the individual requirements
  can overlap.
- A plan is complete when it has the credits, meets every requirement and has the additional program that the admission
  year or the department asks for. A requirement whose rules for that year are not known keeps it open. One that is met
  but needs a check does not, and is counted next to the headline.
- Each course counts once. Home requirements and research take precedence over optional cross-department
  electives. For eligible courses, use the list of all added courses (in the term menu) to give the additional program
  priority. Approved shared credits, GPA, language tests, internship allocations and departmental exceptions need
  separate verification.
- Save the plan as an image, or share it with a link or QR code. The link carries the settings and courses after the
  `#`, which browsers do not send to the server: catalog courses as codes, others with their details. A plan of about
  50 courses fits a QR code that phones can read; beyond that limit only the link is offered. A shared plan opens next to
  the visitor's own, which changes only when they choose to copy the shared one over it.
- The plan stays in the browser under `ttl-graduation-v1`, and those of other universities with `<id>:` before it.
  Timetable import is read-only. Neither the selected
  courses nor the student's settings are sent to the catalog endpoint.

Both build targets prerender `/kaist/plan/catalog.json` from the term archives in `static` and the bulletin data in
`docs/graduation`. Updating the crawler data alone does not extend the supported admission years. Run
`node --test tests/graduation*.test.ts` to check the calculation rules independently of Svelte.

### At the other universities

`/<id>/plan` is the same page for the other universities. What differs comes from
`plan/kaist/rules.ts` for KAIST, which has rules of its own in `src/lib/graduation`, and from `plan/others/rules.ts` for the others,
whose requirements are data: `src/schools/<id>/graduation.json`, as described in `src/lib/graduation/school/format.ts`. The page only
loads that of its own university. They are counted in `src/lib/graduation/school` like this:

- The rows of a department replace those with the same id of its college, and these the ones for all.
- A course counts once: towards the requirement that needs it most, which is one that names it, then a group or an amount that
  is still short. Named required courses come before others of that category, and what is too much for them is elective.
- A course is of a major by the department that offers it and its category, and at Sogang University, whose list has no categories,
  by the department. Those of other departments only count towards the total, unless a list names them. The student can put any
  course somewhere else. Where nobody lists the courses of a requirement, this is the only way.
- What the documents do not say is "no data", and there is no amount for it. Notes that a count cannot follow, and conditions such as a
  thesis or language scores, are for the student to tick off. A plan with any of these left is never complete.

`node scripts/graduation.ts <id> <collected.json>` makes the file of a new university from requirements collected from official
documents, and leaves what it could not find in `docs/graduation/missing.json`. After that `src/schools/<id>/graduation.json` is
edited by hand, so the script does not overwrite it. Every row has its source, which the page links to.

Yonsei covers 57 department and track options for Sinchon and International Campus students. Its rules follow the
[2026 bulletin](https://www.yonsei.ac.kr/bbs/sc/61/1013218/download.do). Coverage for 2022–2025 entrants, second
majors and minors varies by department. Check the notes for substitutions, track eligibility and non-course requirements.

Ewha and POSTECH cover students entering in 2022–2026. Ewha lists designated courses by name for 2026.
For earlier years, check the designated courses against the year's curriculum after counting credits by category.
At POSTECH the planner counts equivalent STC codes once. Courses absent from the public timetable can be
entered by hand.

Sejong and DNUE cover 2022–2026 entrants. Sejong uses the course lists in the annual catalogs and the credit
minima in the registration guide. DNUE combines general education, teacher training and the elementary education
major with one of 13 concentrations. UNIST uses the 2025 and 2026 curricula. Its AI applications and common major
core can also count toward the major without adding credits to the degree twice. See [the remaining checks](docs/graduation/missing.json).

## Universities

See the [university mark sources](docs/university-marks.md) for the logos in the picker and school menu.

The `[school]` in the path picks the university. The pages load its `School` (`src/schools/<id>/index.ts`) and hand it down
as a context (`src/lib/school.ts`), so nothing in the code knows a current university by itself. A visitor downloads the code,
the campus and the catalog of the chosen one only. Language and dark mode are the same for all.

- The name in the header is a menu of all universities. It leads to the same kind of page, if the other one has it.
- `/` leads whoever has been here before to the university that was open last, which is saved as `ttl-school`. "All
  universities" at the end of the menu is `/?all`, which always shows them all.
- The site was KAIST's alone at first. `/` with a shared timetable (`/#…`) or a term (`/?semester=…`), and `/plan` with a
  shared plan, still open KAIST's pages with everything that follows the path. A browser with timetables from that time is
  taken to `/kaist`, where they are as before. See `src/lib/core/start.ts`.

To add a university:

1. `src/schools/<id>/index.ts` exports a `School` (see `src/schools/school.ts`): names, terms, course types, how rooms
   are read, its colours, and which of the features KAIST has. What it does not have is not shown. `/<id>/plan` leads to the
   timetable unless `graduation` is set, which needs a `graduation.json` (see above).
2. The catalogs, as `Catalog` of `src/lib/core/types.ts`, are `static/<id>/{ko,en}/result_<year>_<term>.json`. Departments
   keep their numbers, as saved timetables and links have them. A crawler asks with `request` of `crawler/retry.ts`, or opens a page
   with `openBrowser` of `crawler/browser.ts` if the list cannot be asked for otherwise.
3. `src/schools/<id>/campus.json` lists the buildings with their codes and coordinates, the ids of the campus outline in
   OpenStreetMap and the box to download (`Survey` in `scripts/campus.ts`). `node scripts/campus.ts <id> [overpass.json]`
   draws `campus.ts` from it, and says which buildings it did not find.
4. `<id>` goes into `SCHOOLS` in `src/schools/index.ts`, in the place that it is to have on the first page and in the menu.
   Its pages, card, menu entry, colours and icon come from that.

`colours` needs one official colour, `main`, and can have a `second` one. `src/schools/colours.ts` makes everything else from
their hues: the background, the light of the header, the accents, the map, the icon and what the browser's bars have. `light`
adjusts what does not come out well, such as where the light leans to. The tests check the contrast of every text, and that
no two universities look the same. The colours of all universities and where they are from are in that file, also those of
Sungkyunkwan, Hanyang and Chung-Ang University, which are not on the site yet.

### Their catalogs

A deployment only crawls KAIST. **The catalogs of the other universities are not refreshed by it:** run the command below, look at
the result and commit it. Each makes `static/<id>` and `src/schools/<id>/{departments,semesters}.json` from nothing but the
university's public pages, without signing in.

To collect the same terms at several universities in parallel, run
`node crawler/import.js ewha,postech 2026_1,2026_2,2026_3,2026_4`. The optional last argument is a cache root.
Each university gets a separate folder under it and runs its own requests in order. KAIST and Inha pick their terms
differently, so use their own commands below.

| University | Command | Terms | Time | Needs | Last run |
| --- | --- | --- | --- | --- | --- |
| KAIST | `node crawler_new.js` | the current one, and the next once it is there | part of every build | | every deployment |
| SNU | `node crawler/snu.ts 2026_3,2027_1` | any in its search | 15 s a term | | 2026-12-30 |
| Yonsei University | `node crawler/yonsei.ts 2026_1,2026_2,2026_3,2026_4` | all four terms of 2026 | varies by college | a browser | 2026-12-31 |
| Korea University | `node crawler/korea.ts 2026_3` | any in its search | 35 s a term | | 2026-12-30 |
| Sogang University | `node crawler/sogang.ts 2026_3,2027_1` | any in its form | 30 to 75 s a term | a browser | 2026-12-30 |
| GIST | `node crawler/gist.ts 2026_3` | any in its search | 25 s a term | | 2026-12-30 |
| Inha University | `node crawler/inha.ts` | the current semester and the latest summer or winter | 13 min, almost all for the semester | | 2026-12-30 |
| University of Seoul | `node crawler/uos.ts 2026_3,2026_4` | those on the first page of its board | 10 s a term | | 2026-12-30 |
| Dongguk University | `node crawler/dongguk.ts 2026_3,2026_4` | those that its list shows | 15 s a term | | 2026-12-30 |
| Pusan National University | `node crawler/pusan.ts 2026_3,2026_4` | 2023 to 2026, as in its form | 30 to 60 s a term | a browser | 2026-12-30 |
| Konkuk University | `node crawler/konkuk.ts 2026_3,2026_4` | any in its search | 2 min a term, and about 2 s for every course without its English title yet | | 2026-12-30 |
| Ewha Womans University | `node crawler/ewha.ts 2026_3,2026_4` | undergraduate terms in the public list | varies by term | a browser | 2026-12-30 |
| POSTECH | `node crawler/postech.ts 2026_3,2026_4,2027_1` | terms in PLMS | one request per page of each list and department | | 2026-12-30 |
| Sejong University | `node crawler/sejong.ts 2026_1,2026_3` | spring and fall 2026 | two spreadsheets per notice | | 2026-12-30 |
| UNIST | `node crawler/unist.ts 2026_1,2026_3` | published terms with meeting times | varies by term | a browser | 2026-12-30 |
| Daegu National University of Education | `node crawler/dnue.ts 2026_1,2026_3` | spring and fall 2026 | one workbook per notice | | 2026-12-30 |
| Kongju National University | `node crawler/kongju.ts 2026_1,2026_3` | spring and fall 2026 | handbook and supplement in one ZIP | | 2026-12-30 |
| Busan National University of Education | `node crawler/bnue.ts 2026_1,2026_3` | spring and fall 2026 | one workbook per notice | | 2026-12-30 |
| Seoul National University of Education | `node crawler/snue.ts 2026_1,2026_3` | spring and fall 2026 | one workbook per notice | | 2026-12-30 |
| Joongbu University | `node crawler/jbu.ts 2026_1,2026_3` | spring and fall 2026 | one workbook for both campuses | | 2026-12-30 |
| KOREATECH | `node crawler/koreatech.ts 2026_1,2026_3` | spring and fall 2026 | correction guides, times and room lists | | 2026-12-30 |
| Chuncheon National University of Education | `node crawler/cnue.ts 2026_1,2026_3` | spring and fall 2026 | workbooks and cancellation lists | | 2026-12-30 |
| Cheongju National University of Education | `node crawler/cje.ts 2026_1,2026_3` | spring and fall 2026 | one HWP per term | | 2026-12-30 |

"Any" has only been tried with summer 2026 to spring 2027. What a crawler downloads is kept in `node_modules/.cache/<id>`, or in
a folder given as the last argument, and what is there is not downloaded again. **To refresh a catalog, remove that folder
first.** A broken connection and an answer of 500 or more are tried five times again within a minute (`request` in
`crawler/retry.ts`). A refusal, such as 403 or 429, ends the run at once, and the terms before it are kept in the folder.

The lists that need a browser are opened with [Playwright](https://playwright.dev) by `crawler/browser.ts`. It is not among the
dependencies, as nothing else needs it: `npm install -g playwright && playwright install chromium` gets it. The servers of
Sogang University leave out their intermediate certificate, which is in `crawler/sectigo-ov-r36.pem` with where it is from. If
the university gets its certificate from someone else, the crawler says "unable to verify the first certificate", and that file
has to be replaced.

Not made by code:

- The graduation requirements, `src/schools/<id>/graduation.json`, were read from the official documents by hand. Each has its
  source, page and date.
- The codes, names and positions of the buildings in `campus.json` come from the universities' campus maps. With this file and
  OpenStreetMap alone, `node scripts/campus.ts <id>` makes the same `campus.ts` again, apart from what has been edited in
  OpenStreetMap since.
- English and short names that the lists do not have, in `crawler/uos.ts`, `src/schools/pusan/departments.json` and
  `src/schools/<id>/short.ts`.

The header of the site says on which day the catalogs were collected, which the crawlers write to
`src/schools/<id>/semesters.json`. That has the terms to choose from: a crawler adds those that it is asked for to the ones that
are there, picks the default among all of them, and takes the day of the oldest catalog. A term goes away with its files in
`static/<id>`.

Summer and winter terms (`2026_2`, `2026_4`) come from the same places as the others. Their classes are often on four or five days a
week and for up to nine hours, and many courses are internships or online, without a time. `periods.short` of a `School` has their hours.

Those of GIST come from its public course search. The staff numbers in it are not kept. A term in which few courses other than
research have a time yet is left out. If ZEUS sends a header that Node cannot parse, the importer uses the system's
`curl` executable for the course search.

Those of SNU come from its public course search, as a sheet. The crawler leaves out the research for a thesis and the courses
that SNU has marked to be cancelled.

For Yonsei, `node crawler/import.js yonsei 2026_1,2026_2,2026_3,2026_4` reads 학부(신촌) in the
[public catalog](https://underwood1.yonsei.ac.kr/com/lgin/SsoCtr/initExtPageWork.do?link=handbList&locale=ko).
This covers Sinchon and the International Campus in Songdo. Mirae has a separate catalog. The importer skips cancellations,
merges cross-listings and keeps both the section and practice numbers in groups such as `01-02`. Recorded lectures only
reserve hours when marked 중복수강불가. The international summer and winter programs have separate class hours and
exam schedules. The common exam periods are for the ordinary terms. Only published times for matching sections
are filled in by `crawler/yonsei-exams.ts`. The map places [Songdo](https://www.yonsei.ac.kr/campusMap/sc/view.do?srchCampsFilter=kj)
beside [Sinchon](https://www.yonsei.ac.kr/campusMap/sc/view.do?srchCampsFilter=sc) as an inset.
See `src/schools/yonsei/draw.ts` for the two map extracts.

Those of Korea University come from the public course search of its Seoul campus. A term in which few courses have a time yet is
left out. The search only has undergraduate courses, and neither applicants nor seats. The university's table of periods ends
with the 10th, so classes in later ones only have the time of the periods before those, and none without any. Summer and winter
classes (계절수업) have eight periods of 50 minutes instead, by the notices of
[summer](https://stat.korea.ac.kr/stat/community/notice_under.do?mode=view&articleNo=806705) and [winter
2026](https://stat.korea.ac.kr/stat/community/notice_under.do?mode=view&articleNo=1587910). The buildings are known by the codes
of its campus map, which the search writes in English.

Those of Sogang University come from its public course list (개설교과목 정보,
https://sis109.sogang.ac.kr/sap/bc/webdynpro/sap/zcmw9016?sap-language=KO), which only works in a browser. The crawler searches
there for 대학 in a semester, reads the table, and leaves its notes out, as some have phone numbers. The list is only in Korean,
so course titles and departments are Korean in English too. It does not say whether a course is required: the type of a course
is the years it is recommended for, and each year in the filter finds all ranges with it. Rooms come later than times, as those
of spring 2027 were not there yet in December 2026. `DB` before the number of one is the basement of 다산관 (D).

Those of Inha University come from its two public course lists, of the current semester and of the latest summer or winter term
(강의시간표 under 계절학기). `node crawler/inha.ts regular` or `seasonal` only saves one of them. The first is asked for each department
and kind of general course, in both languages, and a run that broke off goes on where it stopped within a day. Neither list has
other terms, so summer 2026 is missing. The English one of winter 2026 says "Mon~Fri" where the Korean one has 월~목, which is
used. The lists write times as periods of half an hour from 9:00 on, and give the hours of 24 of them; the few classes after
those are taken to go on in half hours. It has neither applicants nor seats. The buildings are known by what the university
writes before their rooms, "하-424" and "5남238", as on its campus map. Classes on other campuses, in hospitals and on the sports
fields are not on the map.

Those of the University of Seoul are spreadsheets on its public board (https://www.uos.ac.kr/korFree/list.do?list_id=CA2,
개설교과목). They are only in Korean and have no teachers. Each is as of the day in the title of its post: fall 2026 is of July 31,
before the course registration, so it has no applicants. The table of periods that comes with winter 2026 has ten by day and six
in the evening, and says that the 10th is the first of the evening. The lists count up to 15, so the 11th is taken to be the
second of the evening, and so on. Buildings are known by the numbers of the university's campus map. The rooms at the sports
field (28) are not on the map, as OpenStreetMap has no building there.

Those of Dongguk University's Seoul campus come from the course list that its front page opens for visitors (시간표 및 강의계획서). The
staff numbers in them are not kept. A term that the list does not show yet is left out. The list gives the hours with each
period, also those of the summer and winter terms, and the students enrolled next to the seats, so there are no applicants. It
has one name for 학술관 (101) and 문화관 (102), and one for 사회과학관 (201) and 경영관 (202), which are told apart by their numbers. Classes
at the Bio-Medi Campus in Goyang, at the 영상센터 in Chungmuro, in the swimming pool and on the sports field are not on the map.

Those of Pusan National University come from its public course list (수강편람,
https://onestop.pusan.ac.kr/page?menuCD=000000000000335), which only works in a browser, as it encodes its requests. The crawler
fills in the form and takes what its Excel button gets: for undergraduates once for each 과목구분, and once with 대학 as 개설과정 and 대학원
as 대학/대학원, for what the professional schools offer to them. The telephone and staff numbers are not kept. A summer or winter has
two parts, 계절수업 and 도약수업. The list has the hours of every class, so no table of periods is needed. Courses of 도약수업 say so in
their type, as they are not held in the same weeks. The list has "21/30" as 제한인원 without saying what the first number is, so
only the limit is kept, as the capacity. Buildings are known by the numbers of the university's campus map, which its rooms
begin with. Classes in Yangsan (양산Y…) and Miryang (밀양M…) are not on the map.

Those of Konkuk University come from the public course search of its Seoul campus (종합강의시간표): `node crawler/konkuk.ts 2026_3` saves
every term named, separated by commas, with the answers in `node_modules/.cache/konkuk` or a folder given after the terms. The search
wants a college for major courses, so a term takes about a hundred requests, one a second. It only has Korean titles. The English ones are
from the descriptions of the courses, one request for each new course, and a course without a description keeps its Korean title. The hours are from
[the university's table](https://www.konkuk.ac.kr/konkuk/2367/subview.do), which has other periods for summer and winter. The search says
that spring 2027 opens on 29 January 2027, 18:00. The number of a section (과목번호) opens its syllabus. The rooms are written with short
names of the buildings, which are explained there and in [the table of the graduate school](https://grad.konkuk.ac.kr/grad/10324/subview.do).

Ewha's [undergraduate timetable](https://www.ewha.ac.kr/ewha/bachelor/timetable.do) lists some sections under several
categories. The importer keeps one copy per course and section, with an English title when the English-taught list has one.
For summer and winter 2026, 전체 means Monday–Thursday and Monday–Friday respectively. The short terms use contact hours
to determine the end time. Where these are missing or longer than a three-hour period, the full period is reserved.
Check irregular labs separately. The [Sinchon map](https://www.ewha.ac.kr/ewha/intro/campus-map.do) groups Education A/B
and Human Ecology/Alumnae by their shared outlines, with the wing in the room label. The medical campuses are off the map.

POSTECH's [public PLMS lists](https://plms.postech.ac.kr/local/ubion/course/lists.php) are joined by syllabus number across
languages and department filters. Different topics can have the same course and section number. In that case the section also
includes its PLMS number. The placeholder 01:00–01:05 lab meeting and unassigned rooms stay unscheduled and unplaced respectively.
The [campus map](https://postech.ac.kr/kor/university-introduction/campus_map.do) includes the laboratory area and RIST.
For outdoor classes on either campus, a `pitch` in `campus.json` identifies a playing field by its OpenStreetMap id.

To refresh both regular terms for either group of three universities in parallel, use a fresh cache directory:

```bash
node crawler/import.js sejong,unist,dnue 2026_1,2026_3 node_modules/.cache/regular-2026
node crawler/import.js kongju,bnue,snue 2026_1,2026_3 node_modules/.cache/regular-2026
node crawler/import.js jbu,koreatech,cnue,cje 2026_1,2026_3 node_modules/.cache/regular-2026
```

Sejong's [spring](https://www.sejong.ac.kr/kor/intro/notice3.do?articleNo=862579&mode=view) and
[fall](https://www.sejong.ac.kr/kor/intro/notice3.do?articleNo=891086&mode=view) notices have Korean and English
workbooks. The course number and section link the two. To add a semester, add its notice number in `crawler/sejong.ts`.
The [campus map](https://www.sejong.ac.kr/kor/intro/campus-map.do?type=BUILDING) uses the timetable's room prefixes.
The [Hotel School](https://www.sejong.ac.kr/kor/intro/notice3.do?articleNo=863816&attachNo=232465&mode=download#page=10)
is in the annex next to Sejong Elementary School.

UNIST's [Browse Open Courses](https://s4hana.unist.ac.kr/sap/bc/webdynpro/sap/zcmw5223_hp?sap-language=ko)
lists undergraduate sections in both languages. The first three digits of a classroom identify its
[campus building](https://www.unist.ac.kr/unist/introduction/campus-map.do). The remainder can include a wing and a subdivision.

Kongju publishes a ZIP for [spring](https://www.kongju.ac.kr/bbs/KNU/2128/422106/artclView.do)
and [fall](https://www.kongju.ac.kr/bbs/KNU/2128/429677/artclView.do). The importer reads HWP tables from the
handbook and supplement. Add a notice in `crawler/kongju.ts` or put the original `YYYY_T.zip` in its cache.
The handbook describes room abbreviations by campus. The graduation planner covers regular daytime programs
for 2022–2026 entrants, including 103 departments and majors for 2026.
Check separate certification, teaching and special admission requirements with the department.
The spring environmental engineering and fall mechanical and automotive engineering (employed entrants)
tables duplicate other departments in the source. The importer skips these duplicates. Period 15 on Saturday
continues the published spacing through period 14. Rooms without an identifiable building stay as text.
The map shows Singwan, Cheonan and Yesan in separate panels. Distances between panels are schematic.
To regenerate it, save one Overpass response per site as `s<way id>.json` using the bounding boxes in
`src/schools/kongju/draw.ts`, then run `node src/schools/kongju/draw.ts <directory>`.

BNUE lists the four years in its [spring](https://www.bnue.ac.kr/board/detail/community01_02/44397)
and [fall](https://www.bnue.ac.kr/board/detail/community01_02/44428) workbooks. The
[curriculum](https://www.bnue.ac.kr/content/life03_04) supplies the credits, including 1.5-credit courses.
TTL assigns stable `BN` numbers to titles in `src/schools/bnue/courses.json`. The [campus map](https://www.bnue.ac.kr/content/intro07_03)
includes the playing fields. Buildings 1 and 2 share one outline. The graduation planner covers 13 concentrations
for 2021–2026 entrants. Two unnamed first-year fall classes are identified as 체육실기2 by the instructor,
room and curriculum. The agricultural practice room is assigned to the Practical Arts building based on
the same course and instructor in the other term.

SNUE's [spring](https://www.snue.ac.kr/snue/na/ntt/selectNttInfo.do?bbsId=1081&mi=1280&nttSn=50971)
and [fall](https://www.snue.ac.kr/snue/na/ntt/selectNttInfo.do?bbsId=1081&mi=1280&nttSn=54288)
sheets include electives alongside each grid. The importer reads the printed time, merges repeated listings
across A/B groups and numbers distinct meetings that reuse a section letter. The fall entry with only
room 408 stays unpinned. The
[first-year guide](https://www.snue.ac.kr/snue/na/ntt/selectNttInfo.do?bbsId=1081&mi=1280&nttSn=52561)
gives period times and room abbreviations for the [campus map](https://www.snue.ac.kr/snue/ca/campusMap/CampusMap.do?mi=3508).
The [curricula](https://www.snue.ac.kr/snue/na/ntt/selectNttList.do?bbsId=1107&mi=1288) cover 13 concentrations
for 2023–2026 entrants. Check the extra credits and substitutions for a microdegree with the university.
TTL keeps a single code per title across cohorts in `src/schools/snue/courses.json`, suffixes reused numbers and
uses local `SN` identifiers for subjects without numbers. For a new term, extend the notice list in the corresponding
importer and check the subject list. Korean-only workbooks retain the original course and instructor names in English.

Joongbu's [spring](https://www.joongbu.ac.kr/board.es?act=view&bid=0007&list_no=329423&mid=a10301000000)
and [August 28 fall revision](https://www.joongbu.ac.kr/board.es?act=view&bid=0007&list_no=344173&mid=a10301000000)
use different column layouts. Keep the two-digit section and the department IDs in `src/schools/jbu/departments.json`.
The [Chungcheong](https://www.joongbu.ac.kr/menu.es?mid=a10106020000) and
[Goyang](https://www.joongbu.ac.kr/menu.es?mid=a10107040000) plans are separate insets. Buildings without OSM
outlines are approximate blocks. To redraw, save one Overpass response per campus as `s<way>.json` using the bounds
in `src/schools/jbu/draw.ts` and run `node src/schools/jbu/draw.ts <directory>`.
The [graduation tables](https://www.joongbu.ac.kr/menu.es?mid=a10305070000) cover single majors for 2022–26 entrants.
Required major credits start in 2024. General education credits changed in 2025. Theme assignments come from the two workbooks.

KOREATECH's [spring](https://portal.koreatech.ac.kr/ctt/bb/bulletin?b=16&p=1551&a=fd&fs=3)
and [fall](https://portal.koreatech.ac.kr/ctt/bb/bulletin?b=16&p=1608&a=fd&fs=2) correction guides determine the
sections. The fall guide needs the [original times](https://portal.koreatech.ac.kr/ctt/bb/bulletin?b=16&p=1601&a=fd&fs=5).
Keep sections with unpublished times searchable. The [first campus map](https://www.koreatech.ac.kr/menu.es?mid=a10107010000) uses only matching room assignments from
[Mechatronics in spring](https://www.koreatech.ac.kr/boardDownload.es?mid=a80702000000&bid=0086&list_no=55172&seq=1)
and [fall](https://www.koreatech.ac.kr/boardDownload.es?mid=a80702000000&bid=0086&list_no=56180&seq=1).
The [university handbooks](https://www.koreatech.ac.kr/board.es?act=view&bid=0002&list_no=55398&mid=a10103010000)
distinguish 2022–26 admission cohorts, including the change in computing tracks.

Chuncheon's [spring](https://www.cnue.ac.kr/cnue/news/notice02.do?mode=view&articleNo=40851)
and [fall](https://www.cnue.ac.kr/cnue/news/notice02.do?mode=view&articleNo=41702) workbooks need their
[spring](https://www.cnue.ac.kr/cnue/news/notice02.do?mode=view&articleNo=40874) and
[fall](https://www.cnue.ac.kr/cnue/news/notice02.do?mode=view&articleNo=41638) cancellation lists.
Rooms 202 and 204 without a building stay as text and have no pin on the [campus map](https://www.cnue.ac.kr/cnue/intro/campus-map.do).
The [curricula](https://www.cnue.ac.kr/cnue/info/curriculum.do?mode=view&articleNo=40815) cover 12 concentrations
for 2023–26 entrants and the [revised practicum](https://www.cnue.ac.kr/cnue/news/notice02.do?mode=view&articleNo=42101).

Cheongju publishes [spring](https://www.cje.ac.kr/web/board/brdDetail.do?menu_cd=000210&num=94831)
and [fall](https://www.cje.ac.kr/web/board/brdDetail.do?menu_cd=000210&num=95207) HWP grids.
[Periods](https://www.cje.ac.kr/web/board/brdDetail.do?menu_cd=000210&num=88101) start ten minutes after the hour.
Off-campus sports sites keep their names outside the [campus map](https://www.cje.ac.kr/web/content.do?menu_cd=000057). The [curriculum](https://www.cje.ac.kr/web/board/brdDetail.do?menu_cd=000061&num=94783)
covers 12 concentrations for 2022–26 entrants. Both teacher-training universities omit course numbers from the schedules.
Preserve the local `CN` and `CJ` codes when adding terms. Korean titles and instructors remain in the English catalogs.

DNUE posts a weekday grid for [spring](https://www.dnue.ac.kr/kor/CMS/Board/Board.do?board_seq=17768&mCode=MN226&mgr_seq=30&mode=view)
and [fall](https://www.dnue.ac.kr/kor/CMS/Board/Board.do?board_seq=18603&mCode=MN226&mgr_seq=30&mode=view).
Add the final notice number to `crawler/dnue.ts` for a new term. The workbook has Korean titles only. The `DN` codes in
`src/schools/dnue/courses.json` are stable identifiers assigned by TTL. Each entry also has its credits and category
from the [curriculum tables](https://www.dnue.ac.kr/kor/CMS/Board/Board.do?mCode=MN120&mgr_seq=77&mode=list&searchCategory=c002).
Sections show the year of study followed by the class number or range. The weekly grid labels physics and chemistry
on odd weeks, biology and earth science on even weeks. The four labs share one course credit entry.
On the [map](https://www.dnue.ac.kr/kor/CMS/Contents/Contents.do?mCode=MN028),
Sangnok Future and Arts share an outline. P2 is room 135 in Future Hall.

## Deploying

The same code builds for two Cloudflare targets (see `vite.config.ts`):

| Target | When | Rendering |
| --- | --- | --- |
| Workers | default, or `TTL_TARGET=workers` | Server-side rendering per request. The locale and theme come from the `ttl-locale` / `ttl-theme` cookies or `Accept-Language`; `?semester=2026_2` picks the semester. |
| Pages | `CF_PAGES` is set (Cloudflare Pages builds), or `TTL_TARGET=pages` | Prerendered into `.svelte-kit/cloudflare`. Pages run no server, so the visitor's locale, theme and `?semester=` apply after hydration. |

`pnpm deploy` builds and runs `wrangler deploy` with `wrangler.jsonc`. A Workers build of a spring catalog
(~1.4 MB of JSON) parses the catalog on every request, which may not fit the Workers Free plan's CPU limit.

SvelteKit is configured in `vite.config.ts`; `src/lib` and `src/schools` are imported through the subpath imports
`#lib/*` and `#schools/*` declared in `package.json`.
