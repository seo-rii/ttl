import type { Component } from 'svelte';
import type { Saved } from '../state/storage.ts';
import type { CourseGroup, CourseIndex, Offering } from './index.ts';
import type { Course, Need, Requirement, Translate } from './model.ts';

/** What the planner page has to know of a university. KAIST has rules of its own, all others are read from a file. */

/** What a student enters. Its fields are those of the university. */
export interface Plan<P> {
	profile: P;
	courses: Course[];
	/** What was ticked off by hand. Only where there is something to tick off. */
	ticks?: string[];
}

export interface SharedPlan<P> extends Plan<P> {
	/** Codes of courses that are not in this catalog. They are left out. */
	missing: string[];
}

export interface Report {
	/** In the order of the cards. */
	rows: Requirement[];
	total: number;
	/** Null if it is not known. */
	totalTarget: number | null;
	/** What to check beside the requirements. */
	review: string[];
}

export interface Progress {
	/** Nothing is missing, and nothing is left to check that is known here. */
	complete: boolean;
	/** How many requirements are met. */
	met: number;
	/** What is left, split around its number so that this can roll. */
	headline: { before: string; count?: number; after: string };
	/** The figures below it. They never say more than the headline. */
	detail: string;
	/** For a place with room for a few words only. */
	brief: [label: string, value: string];
	/** What a complete plan still says nothing about, where `detail` is not shown. */
	caveat?: string;
	/** The headline in one piece. */
	sentence: string;
	/** Of the bar, from 0 to 1. Only a complete plan fills it. Undefined if nobody knows. */
	value?: number;
}

export interface Search {
	index?: CourseIndex;
	term: string;
	rows: Requirement[];
	/** Whether a course was already taken in another term. Those go last. */
	taken: (course: Course) => boolean;
	query?: string;
	/** A requirement's id, or `other`. */
	filter?: string;
	/** One unmet condition of that requirement. */
	need?: Need;
}

/** The rules for one student. */
export interface Counter<R extends Report> {
	report(courses: Course[], ticks: string[]): R;
	progress(report: R): Progress;
	/** The courses to choose from. */
	list(search: Search): CourseGroup[];
	/** Retakes of a course share a key. */
	key(course: Course): string;
	/** The student in a few words: admission, major and program. */
	about: string[];
	/** Where a course can be put by hand. */
	places?: { id: string; label: string }[];
	/** Of these ticks, the ones that still mean the same as in the rules of `before`. */
	keep?(ticks: string[], before: Counter<R>): string[];
}

export interface Rules<P = any, R extends Report = any> {
	/** What is there before anybody enters anything. */
	profile: P;
	/** The term of admission. */
	entry(profile: P): string;
	/** Admission years, the newest one first. */
	years: number[];
	/** Where a plan is saved, and the timetables. */
	key: string;
	saved: Saved;
	count(profile: P, t: Translate): Counter<R>;
	hue(id: string): number;
	/** The current code of a course. */
	canonical(code: string): string;
	/** The course of a code can be another one each term. */
	varies(code: string): boolean;
	/** The category of a course for its row, in short and in full. */
	category(course: Course, t: Translate): [short: string, full: string];
	/** The room that a code takes, if it is more than usual. */
	codeWidth?: number;
	/** Terms without a catalog take the courses of the others. */
	anyTerm: boolean;
	/** The plan in what was saved. Null if it is damaged. */
	parse(raw: string): Plan<P> | null;
	write(plan: Plan<P>): string;
	/** The courses of the saved timetable of a term. */
	import(term: string): Promise<Course[]>;
	link(plan: Plan<P>, offerings: Offering[]): Promise<string>;
	open(hash: string, offerings: Offering[]): Promise<SharedPlan<P> | null>;
	/** What the form for courses that are not listed asks for. */
	form: {
		hint(t: Translate): string;
		/** Categories, those of the catalog. None if it has no such thing. */
		types(t: Translate): { value: string; label: string }[];
		type: string;
		/** Activity units beside the credits. */
		units: boolean;
		/** A code as the catalog writes it. */
		tidy(code: string): string;
	};
	parts: {
		/** The form for the profile. */
		Settings: Component<{ planner: any; sheet: boolean; hideMet: boolean }, object, 'hideMet'>;
		/** What the calculation cannot decide, and where to look it up. */
		Notes: Component<{ planner: any }>;
		/** Where a course counts, in the list of those that were taken. */
		Placement: Component<{ planner: any; course: Course }>;
		/** It has room beside the course, not below it. */
		placedBeside?: boolean;
		/** More about a requirement, below what is missing. */
		About?: Component<{ planner: any; row: any }>;
		/** What to tick off, below the requirements. */
		Conditions?: Component<{ planner: any }>;
	};
}
