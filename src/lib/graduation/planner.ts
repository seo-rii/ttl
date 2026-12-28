import { matchCourses, matchesText, normalize, specialTopic, type CourseIndex, type Offering } from './catalog.ts';
import { canonical, organization, type Course, type Department, type Need, type Profile, type Requirement } from './model.ts';
import { simulate } from './simulator.ts';

/** A course as the planner lists it: `category` is the requirement it would count towards. */
export interface Listed {
	course: Course;
	category: string;
}

export interface CourseGroup {
	kind: 'missing' | 'open' | 'found' | 'elsewhere';
	items: Listed[];
}

/** Requirements with more alternatives than this read as a free choice, not as a required course. */
const FEW = 10;

/** Which of them to finish first. Humanities are a free choice whatever is missing. */
const URGENCY = ['basic', 'required', 'general', 'basicElective', 'advanced', 'program', 'activities', 'research'];

export type Categorize = (course: Course) => string;

/** Finds the requirement a course counts towards when nothing else was taken, or `other`. */
export function categorizer(profile: Profile): Categorize {
	const known = new Map<string, string>();
	return (course) => {
		const key = [course.code, course.semester, course.type, course.credit, course.au].join('|');
		let category = known.get(key);
		if (category === undefined) {
			category = simulate(profile, [course], (ko) => ko).rows.find((row) => row.used.length)?.id ?? 'other';
			known.set(key, category);
		}
		return category;
	};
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

/** Special topics share a code, so theirs have to agree on the subtitle too. */
function offeredIn(offerings: readonly Offering[], course: Course) {
	const topic = specialTopic(course.code) ? normalize(course.subtitle ?? '') : undefined;
	return new Set(offerings
		.filter((offering) => offering.code === course.code && (topic === undefined || normalize(offering.subtitle ?? '') === topic))
		.flatMap((offering) => offering.semesters));
}

interface Search {
	index?: CourseIndex;
	major: Department;
	categorize: Categorize;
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

/** What to show for a term: what is missing first, then everything else, then other terms. */
export function listCourses({ index, major, categorize, term, rows, taken, query = '', filter = '', need }: Search): CourseGroup[] {
	const q = normalize(query);
	const options = need?.options;
	const listed = (course: Course) => ({ course, category: categorize(course) });
	const open = matchCourses(index?.offerings ?? [], '', term, '').map(listed);

	function rank({ course, category }: Listed) {
		const names = [course.code, course.old, course.title, course.english].flatMap((name) => (name ? [normalize(name)] : []));
		const own = organization(course) === major;
		return [
			q && names.includes(q) ? 0 : 1,
			taken(course) ? 1 : 0,
			q && names.some((name) => name.startsWith(q)) ? 0 : 1,
			own && category === 'required' ? 0 : category === 'basic' ? 1 : own ? 2 : course.type === '선택(석/박사)' ? 5 : category === 'other' ? 4 : 3
		];
	}
	function sorted(items: Listed[]) {
		return items.map((item) => ({ item, rank: rank(item) }))
			.sort((a, b) => a.rank.reduce((order, value, i) => order || value - b.rank[i], 0))
			.map(({ item }) => item);
	}

	const wanted = open.filter(({ course, category }) =>
		(!filter || (options ? options.includes(canonical(course.code)) : category === filter)) && (!q || matchesText(course, q)));
	const groups: CourseGroup[] = [];
	if (q || options) {
		groups.push({ kind: 'found', items: sorted(wanted) });
	} else {
		const codes = new Set(open.map(({ course }) => canonical(course.code)));
		const order = new Map<string, number>();
		for (const row of filter ? rows.filter((row) => row.id === filter) : URGENCY.flatMap((id) => rows.filter((row) => row.id === id))) {
			for (const { label, options = [] } of row.needs) {
				if (!filter && options.length > FEW) continue;
				// A condition named after its course lists substitutes too. Suggest them only without that course.
				const named = canonical(label) === options[0] && codes.has(options[0]);
				for (const code of named ? options.slice(0, 1) : options) if (!order.has(code)) order.set(code, order.size);
			}
		}
		const at = ({ course }: Listed) => order.get(canonical(course.code));
		const missing = (filter ? open : wanted).filter((item) => at(item) !== undefined && !taken(item.course))
			.sort((a, b) => at(a)! - at(b)!);
		groups.push({ kind: 'missing', items: missing }, { kind: 'open', items: sorted(wanted.filter((item) => !missing.includes(item))) });
	}
	if (index && (q.length > 1 || options)) {
		const here = new Set(open.map(({ course }) => course.code));
		const items = matchCourses(index.offerings, query, '', '', options)
			.filter((course) => !here.has(course.code))
			.map(listed)
			.filter(({ category }) => !filter || options || category === filter);
		groups.push({
			kind: 'elsewhere',
			items: sorted(items).slice(0, 20).map(({ course, category }) => ({
				course: { ...course, semester: nearestTerm(offeredIn(index.offerings, course), term) }, category
			}))
		});
	}
	return groups.filter((group) => group.items.length);
}
