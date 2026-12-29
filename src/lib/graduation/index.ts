import type { Course } from './model.ts';

/* The courses to choose from, whatever the university. */

/** Group sections only when the transcript fields are identical. */
export interface Offering extends Omit<Course, 'semester'> {
	semesters: string[];
}

export interface CourseIndex {
	semesters: string[];
	offerings: Offering[];
}

/** A course as the planner lists it: `category` is the requirement it would count towards. */
export interface Listed {
	course: Course;
	category: string;
}

export interface CourseGroup {
	/** `any` are the courses known of other terms, for one without a catalog. */
	kind: 'missing' | 'open' | 'any' | 'found' | 'elsewhere';
	items: Listed[];
}

/** In front of the id of a requirement, this is the tick of who has checked what the courses do not show. */
export const CHECKED = '~';

export function normalize(text: string) {
	return text.normalize('NFKC').toLowerCase().replace(/[.\s·-]/g, '').replaceAll('데이타', '데이터');
}

/** `query` is already normalized. */
export function matchesText(course: Omit<Course, 'semester'>, query: string) {
	return [course.code, course.old, course.title, course.english, course.type].some(s => s && normalize(s).includes(query));
}

function position(term: string) {
	const [year, part] = term.split('_').map(Number);
	return year * 4 + part;
}

/** The term closest to `from`, the later one of two that are equally close. */
export function nearestTerm(terms: Iterable<string>, from: string): string {
	let best = '';
	for (const term of terms) {
		const distance = Math.abs(position(term) - position(from));
		const shortest = best ? Math.abs(position(best) - position(from)) : Infinity;
		if (distance < shortest || (distance === shortest && term > best)) best = term;
	}
	return best;
}
