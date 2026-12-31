/**
 * The graduation requirements of a university, as `src/schools/<id>/graduation.json` has them. `scripts/graduation.ts`
 * makes these files from what was collected of official documents. Every number has a source, and what was not found is
 * null or missing, never a guess. The texts are untrusted: they are only ever shown as text.
 */

/** English only where there is an official English text. */
export interface Texts {
	ko: string;
	en?: string;
}

export interface Source {
	title: string;
	url: string;
	/** Of the document, if it has one. */
	date?: string;
}

/** Where something is written: a key of `sources`, and the page or place in it. */
export interface Cited {
	source: string;
	page?: string;
}

/**
 * Courses that count. One of the codes, beginnings of codes or titles has to fit, or the category and the department,
 * of which one may be missing.
 */
export interface Match {
	/** Categories as the catalog of the university writes them. */
	types?: string[];
	codes?: string[];
	prefixes?: string[];
	titles?: string[];
	departments?: string[];
}

/**
 * What a row is about, which says where its courses count.
 * - `general`: general education. No other row but its total has these courses too.
 * - `generalTotal`: all of general education together.
 * - `required` and `major`: a part of the credits of the major, of its required ones and of any.
 * - `majorTotal`: the least that any major asks for, for those whose own number is not known.
 * - `basics`: courses for a major that are not a part of its credits.
 * - `other`: anything else that has credits of its own.
 * - `within`: a part of other rows, so its courses count there too.
 * - `second`: only for students of another department, `only` for one kind of second major.
 */
export type Part = 'general' | 'generalTotal' | 'required' | 'major' | 'majorTotal' | 'basics' | 'other' | 'within' | 'second';

export type Second = 'double' | 'minor';

export interface Group {
	label: Texts;
	credits?: number;
	courses?: number;
	/** How many of the groups after this one need a course. */
	areas?: number;
	of: Match;
	/** Courses that are required elsewhere and accepted here as well, by code. */
	also?: string[];
}

export interface Row extends Cited {
	id: string;
	part: Part;
	label: Texts;
	credits?: number;
	/** How many courses, if that is what is asked for. */
	courses?: number;
	/** What counts for it. */
	match?: Match;
	/** Only one code from each group counts towards this 'within' requirement, e.g. POSTECH STC. */
	equivalents?: string[][];
	/** Courses that are required elsewhere and accepted here as well, by code. */
	also?: string[];
	/** Each of these is needed. */
	all?: { code?: string; title: string }[];
	groups?: Group[];
	/** Only so many of the groups are needed. All of them otherwise. */
	choose?: number;
	/** The same course counts again in another term. With oncePerTerm, all codes in this row share one attempt per term. */
	repeat?: true | 'oncePerTerm';
	only?: Second;
	/** In Korean: what the numbers do not say, such as exceptions. */
	note?: string;
	/** The note leaves nothing to check. It repeats what is counted, or names what is accepted too. */
	aside?: true;
	/** The note says that the numbers are derived or doubtful. */
	unsure?: true;
}

/** What no list of courses can show: language tests, a thesis, volunteering. */
export interface Condition extends Cited {
	id: string;
	label: Texts;
	detail?: Texts;
	/** Only for students of another department. */
	only?: Second;
	/** There is no such condition here, although others at the university have it. */
	none?: true;
}

/** Admission years, both included. Still in force if `to` is null. */
export interface Cohort {
	from: number;
	to: number | null;
}

export interface GeneralCohort extends Cohort {
	/** Null if it is not known. */
	total?: number | null;
	rows: Row[];
	conditions?: Condition[];
}

/** Credits of a major. `major` is all of them. What is null was not found. */
export interface MajorCredits {
	major?: number | null;
	required?: number | null;
	elective?: number | null;
}

export interface DepartmentCohort extends Cohort, Cited {
	total?: number | null;
	/** The total is that of a part of the degree only. */
	partial?: true;
	/** There is no general education in it. */
	noGeneral?: true;
	/** By path. A path that is missing is not offered here. */
	paths: Record<string, MajorCredits>;
	/** What a student of another department needs here. */
	asDouble?: MajorCredits;
	asMinor?: MajorCredits;
	rows?: Row[];
	conditions?: Condition[];
	/** About the credits of the major. */
	note?: string;
	unsure?: true;
}

export interface DepartmentRules {
	name: Texts;
	/** A key of `colleges`, or the name of the college. */
	college?: string;
	/** What the catalogs call it. */
	catalog: string[];
	/** It can only be the second major. */
	secondOnly?: true;
	cohorts: DepartmentCohort[];
}

export interface PathRules {
	name: Texts;
	/** It takes a second department, */
	second: boolean;
	/** of those that can only be the second one. */
	secondOnly?: true;
	/** For minors, `asMinor` of the second department counts, otherwise `asDouble`. */
	minor?: true;
	note?: string;
	/** The number is from the page of one department, so others have to ask. */
	unsure?: true;
}

export interface Graduation {
	/** The day on which the sources were read. */
	checked: string;
	/** Admission years, both included. */
	years: [first: number, last: number];
	/** Categories of the catalog that mean the major, and those among them that mean its required courses. None if the catalog has no such thing. */
	types: { major: string[]; required: string[] };
	sources: Record<string, Source>;
	paths: Record<string, PathRules>;
	common: GeneralCohort[];
	colleges?: Record<string, { name: Texts; cohorts: GeneralCohort[] }>;
	departments: Record<string, DepartmentRules>;
}
