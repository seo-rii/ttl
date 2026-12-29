import common from '../../../docs/graduation/common.json' with { type: 'json' };
import majors from '../../../docs/graduation/majors.json' with { type: 'json' };
import index from '../../../docs/graduation/major-courses.json' with { type: 'json' };
import mutual from '../../../docs/graduation/mutual-courses.json' with { type: 'json' };
import type { Match } from './school/format.ts';

export { common };
export const departments = majors.departments;
/** Level-5 courses that undergraduates can take for credit (상호인정), in the departments other majors draw on. */
export const mutualCourses = new Set(mutual.lists.flatMap(list => list.courses));
export type Department = keyof typeof departments;
export type Path = 'undecided' | 'advanced' | 'minor' | 'double' | 'flexible' | 'ai' | 'semiconductor';
export type Translate = (ko: string, en: string) => string;

export const minorPrograms = {
	CTP: { ko: '문화기술학', en: 'Culture Technology', id: '72059391740163078' },
	STP: { ko: '과학기술정책학', en: 'Science and Technology Policy', id: '72059391740164437' },
	FSM: { ko: '미래전략', en: 'Future Strategy', id: '72059391740163895' },
	DHS: { ko: '디지털인문사회과학', en: 'Digital Humanities and Social Sciences', id: '72059391740165576' },
	ECN: { ko: '경제학', en: 'Economics', id: '72059391740166672' }
};
export type MinorProgram = keyof typeof minorPrograms;

export interface Profile {
	year: number;
	term: 1 | 3;
	major: Department;
	path: Path;
	secondary: Department;
	minorProgram?: MinorProgram;
	/** Optional curriculum chosen for a second department. Defaults to admission. */
	secondaryYear?: number;
	secondaryTerm?: 1 | 3;
	international: boolean;
	talent: boolean;
}

/** One earned course. Keep the credits and classification from the term taken. */
export interface Course {
	code: string;
	old?: string | null;
	title: string;
	english?: string;
	type: string;
	credit: number;
	au: number;
	semester: string; // YYYY_T
	subtitle?: string;
	/** Explicit placement of a dual-eligible course for this particular program. */
	preferredProgram?: string;
	/** Universities other than KAIST: the department that offers it, */
	dept?: string;
	/** and the requirement it was put into by hand. */
	place?: string;
}

export interface Need {
	label: string;
	/** Alternatives for this unfulfilled condition, in canonical catalog codes. */
	options?: string[];
	/** Universities other than KAIST: any of these would do, */
	match?: Match;
	/** or it is this course. */
	title?: string;
}

export interface Requirement {
	id: string;
	label: string;
	earned: number;
	target: number | null;
	unit?: 'AU' | 'courses';
	needs: Need[];
	/** Questions the transcript alone cannot answer, */
	review?: string[];
	/** whether the student has settled them, */
	settled?: boolean;
	/** and what is good to know without a question. */
	asides?: string[];
	/** Nobody knows which courses count, */
	byHand?: boolean;
	/** or how much is needed. */
	unknown?: boolean;
	/** Selected courses used in this category, not every eligible course. */
	used: Course[];
}

export function canonical(code: string): string {
	return Object.hasOwn(index.aliases, code) ? index.aliases[code as keyof typeof index.aliases] : code;
}

/** Some academic units and their course prefixes have different identifiers. */
export function organization(course: Pick<Course, 'code'>) {
	const prefix = canonical(course.code).split('.')[0];
	return ({ BTM: 'MSB', SS: 'SSE', FX: 'AIF' } as Record<string, string>)[prefix] ?? prefix;
}

export function cohort<T extends { fromYear: number; toYear: number; fromTerm?: string; toTerm?: string }>(
	rows: readonly T[], year: number, term: 1 | 3
) {
	return rows.find((r) => year >= r.fromYear && year <= r.toYear &&
		!(year === r.fromYear && r.fromTerm === 'fall' && term === 1) &&
		!(year === r.toYear && r.toTerm === 'spring' && term === 3));
}

export function credits(courses: readonly Course[]) {
	return courses.reduce((total, course) => total + course.credit, 0);
}
