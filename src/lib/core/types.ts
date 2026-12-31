/** One weekly meeting. `date` is 0 = Monday … 6 = Sunday. */
export interface TimeSlot {
	date: number;
	sh: number;
	sm: number;
	eh: number;
	em: number;
	/** A meeting that alternates between labs can have its own room and week. */
	room?: string;
	/** Exact local calendar day of an exam, in YYYY-MM-DD. date still holds its weekday. */
	on?: string;
	week?: 'odd' | 'even';
}

/** What identifies a catalog course section across refreshes, locales and share links. */
export interface LectureIdentity {
	code?: string;
	old?: string | null;
	group?: string;
	dept?: number;
	custom?: boolean;
}

/** Public teaching content, in the language of the source document. */
export interface CoursePlan {
	/** A curriculum outline has no semester-specific syllabus or exam information. */
	scope?: 'course';
	overview?: string;
	objectives?: string;
	grading?: string;
	textbooks?: string;
	/** Week or date labels come from the source. Some plans omit weeks or combine them. */
	weeks?: string[];
}

export interface Lecture extends LectureIdentity {
	title: string;
	type?: string;
	prof?: string[];
	where?: string | null;
	time: TimeSlot[];
	/** Public syllabus for this section and term, when its URL is supplied by the catalog. */
	syllabus?: string;
	plan?: CoursePlan;
	/** The weekday and time that both the midterm and the final exam use. A day early in catalogs before 2025_1. */
	exam?: TimeSlot[];
	/** Separate published sittings. An absent key leaves the time unknown. */
	examTimes?: Partial<Record<'midterm' | 'final', TimeSlot[] | null>>;
	/** Official notice specific to this section, distinct from the university calendar. */
	examSources?: Partial<Record<'midterm' | 'final', string>>;
	credit: number;
	au?: number;
	kcode?: string | null;
	cap?: number;
	reg?: number;
}

export interface Catalog {
	data: Lecture[];
	version: number;
	deptMap: Record<string, string>;
}

/** `[start, end]` in minutes since midnight. */
export type Segment = [start: number, end: number];

/** A part of the week to look for courses in, in minutes since midnight. Any day if `date` is null. */
export interface TimeRange {
	date: number | null;
	start: number;
	end: number;
}

/** `YYYY_T`, T = 1 spring, 2 summer, 3 fall, 4 winter. */
export type TermKey = `${number}_${1 | 2 | 3 | 4}`;
