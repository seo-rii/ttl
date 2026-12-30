import type { ExamCalendar } from '../lib/core/exams.ts';
import type { Locale } from '../lib/core/preferences.ts';
import type { TermManifest } from '../lib/core/terms.ts';
import type { Lecture } from '../lib/core/types.ts';
import type ko from '../lib/string/ko.ts';
import type { Colours } from './colours.ts';

type Messages = Record<keyof typeof ko, string>;

/** A text in each language of the site. */
export type Texts = Record<Locale, string>;

export interface Place {
	/** A building on the map, "E3-1". */
	code: string;
	/** What says where in the building, "1501호", if the catalog has it. */
	room: string;
}

/** The course and section to open, and the term it is in. */
export interface SyllabusTerm {
	year: number;
	term: number;
	locale: Locale;
}

/**
 * What differs between universities. `src/schools/<id>/index.ts` exports one of these as its default,
 * and `src/schools/<id>/campus.ts` the drawing of its campus, a `Campus`. `src/schools/index.ts` lists them.
 */
export interface School {
	/** The name of its folder, and what its addresses begin with. */
	id: string;
	/** Static path of the university emblem or official icon. */
	logo: string;
	/** What notes call the university, "KAIST". */
	shortName: string;
	name: Texts;
	/** Title of the timetable page. */
	title: Texts;
	/** Its colours, which those of the page are made from. */
	colours: Colours;
	/** The file of its icon. Without one, the mark of the site is drawn in its colours. */
	icon?: string;
	/** The day on which its catalogs were collected, `2026-12-29`. Not for KAIST, whose catalogs say when they were crawled. */
	collected?: string;
	/** The terms to choose from. */
	semesters: TermManifest;
	/** What the interface says differently for this university, such as the names of its terms. */
	messages?: Record<Locale, Partial<Messages>>;
	/** When classes usually start, in minutes: in spring and fall, and in the shorter summer and winter terms. */
	periods: { regular: number[]; short: number[] };

	/** Exam times: the tables of midterms and finals, and the exams of a course. */
	exams: ExamCalendar;
	/** The graduation planner. */
	graduation: boolean;
	/** Applicants and seats of a course. */
	competition: boolean;
	/** Former offerings of a course, in `other.json` next to the catalogs. */
	history: boolean;
	/** Pages of the courses on OTL. */
	otl: boolean;
	/** The syllabus of a course, among all `sections` of it in that term. */
	syllabus?(lecture: Pick<Lecture, 'code' | 'group' | 'prof' | 'kcode'>, sections: Pick<Lecture, 'prof'>[], term: SyllabusTerm): string | undefined;
	/** Number of the department whose courses are added to the catalog by hand. */
	addedByHand?: number;

	/** A search first lists what has its text as it is, then what only has all its letters, as very large catalogs have many of those. */
	exactFirst: boolean;
	/** Course titles that are never offered for timetable planning. */
	ignoredTitles: string[];
	/** What the type filter offers: how the types of the catalogs begin, unless `isType` finds them. */
	types: Record<Locale, string[]>;
	/** Whether a course of this type is one of those that the filter was set to. */
	isType?(type: string, chosen: string): boolean;
	/** The credits of a timetable are also summed up by type, unless that does not say what they count for. */
	creditsByType?: false;
	/** Short names of types and departments, where the full ones are too long for the course list. */
	shortType(type: string): string;
	shortDept(name: string): string;

	/** A `where` text written out, one place per line. */
	fullPlace(where: string): string;
	/** What fits on a timetable block, from one line of that. */
	shortPlace(line: string): string;
	/** The building, whose code may be on the map or not, and the room in one line of it. */
	building(line: string): Place | null;
	/** What the map calls a building, if not by its code. */
	buildingName?(code: string, locale: Locale): string;

	/** Course codes look like `CS.20004`, which short links have a form for. Any other codes take a little more room. */
	kaistCodes: boolean;
}
