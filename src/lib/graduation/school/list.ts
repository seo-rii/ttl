import { matchesText, nearestTerm, normalize, type CourseGroup, type CourseIndex, type Listed } from '../index.ts';
import type { Course, Need } from '../model.ts';
import type { Search } from '../rules.ts';
import type { SchoolRules } from './evaluate.ts';
import { fits } from './match.ts';

/** At most this many courses of other terms. */
const ELSEWHERE = 20;
/** What comes first in the list, before courses for the total only. */
const ORDER = ['major.required', 'major', 'major.elective', 'second'];

/** The newest record of each course, of one term or of all. */
function newest({ offerings }: CourseIndex, term: string, wanted: (course: Course) => boolean) {
	const courses = new Map<string, Course>();
	for (const { semesters, ...record } of offerings) {
		if (term && !semesters.includes(term)) continue;
		// Sections with one code can be different courses.
		const key = record.code + '/' + record.title;
		if (courses.has(key)) continue;
		const course = { ...record, semester: term || semesters[0] };
		if (wanted(course)) courses.set(key, course);
	}
	return [...courses.values()];
}

/** What to show for a term: what is missing first, then everything else, then other terms. */
export function listSchoolCourses(rules: SchoolRules, category: (course: Course) => string, { index, term, rows, taken, query = '', filter = '', need }: Search): CourseGroup[] {
	if (!index) return [];
	const q = normalize(query);
	const hasCatalog = index.semesters.includes(term);
	const meets = ({ title, match }: Need, course: Course) => (match ? fits(course, match, title ? rules.ownDepartments : undefined) : false);
	const wanted = (course: Course) => (!q || matchesText(course, q))
		&& (!filter || (need ? meets(need, course) : filter === 'other' ? category(course) === filter : rules.accepts(filter, course)));
	const listed = (course: Course): Listed => ({ course, category: category(course) });

	function sorted(courses: Course[]) {
		return courses.map((course) => {
			const item = listed(course);
			const names = [course.code, course.title, course.english].flatMap((name) => (name ? [normalize(name)] : []));
			const place = ORDER.indexOf(item.category);
			return {
				item, rank: [
					q && names.includes(q) ? 0 : 1, taken(course) ? 1 : 0, q && names.some((name) => name.startsWith(q)) ? 0 : 1,
					item.category === 'other' ? ORDER.length + 1 : place < 0 ? ORDER.length : place
				]
			};
		}).sort((a, b) => a.rank.reduce((order, value, i) => order || value - b.rank[i], 0)).map(({ item }) => item);
	}

	// Without a catalog of the term, the courses of the others, as they are often the same.
	const open = newest(index, hasCatalog ? term : '', wanted).map((course) => ({ ...course, semester: term }));
	const groups: CourseGroup[] = [];
	const kind = hasCatalog ? 'open' : 'any';
	if (q || need) groups.push({ kind: 'found', items: sorted(open) });
	else {
		const byName = (filter ? rows.filter(({ id }) => id === filter) : rows.filter(({ id }) => id !== 'second')).flatMap((row) => row.needs.filter(({ title }) => title));
		const order = new Map<Course, number>();
		for (const course of open) {
			const at = taken(course) ? -1 : byName.findIndex((need) => meets(need, course));
			if (at >= 0) order.set(course, at);
		}
		const missing = [...order.keys()].sort((a, b) => order.get(a)! - order.get(b)!).map(listed);
		groups.push({ kind: 'missing', items: missing }, { kind, items: sorted(open.filter((course) => !order.has(course))) });
	}
	if (hasCatalog && (q.length > 1 || need)) {
		const here = new Set(open.map(({ code, title }) => code + '/' + title));
		const terms = new Map(index.offerings.map(({ code, title, semesters }) => [code + '/' + title, semesters]));
		const items = sorted(newest(index, '', (course) => !here.has(course.code + '/' + course.title) && wanted(course))).slice(0, ELSEWHERE);
		groups.push({
			kind: 'elsewhere',
			items: items.map(({ course, category }) => ({ course: { ...course, semester: nearestTerm(terms.get(course.code + '/' + course.title) ?? [], term) }, category }))
		});
	}
	return groups.filter((group) => group.items.length);
}
