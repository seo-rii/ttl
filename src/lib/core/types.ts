/** One weekly meeting. `date` is 0 = Monday … 6 = Sunday. */
export interface TimeSlot {
	date: number;
	sh: number;
	sm: number;
	eh: number;
	em: number;
	/** A meeting that alternates between labs can have its own room and week. */
	room?: string;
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

export interface Lecture extends LectureIdentity {
	title: string;
	type?: string;
	prof?: string[];
	where?: string | null;
	time: TimeSlot[];
	/** The weekday and time that both the midterm and the final exam use. A day early in catalogs before 2025_1. */
	exam?: TimeSlot[];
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
