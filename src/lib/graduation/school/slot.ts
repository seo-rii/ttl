import type { Group, Match, Row, Texts } from './format.ts';
import type { Course, Need } from '../model.ts';
import { fits, sameCode, sameTitle } from './match.ts';

export type Unit = 'courses' | undefined;

/** What of a row counts courses. */
export type Counted = Pick<Row, 'credits' | 'courses' | 'match' | 'all' | 'groups' | 'choose' | 'also' | 'equivalents'>;

type Item = NonNullable<Row['all']>[number];

export const creditsOf = (courses: readonly Course[]) => courses.reduce((sum, course) => sum + course.credit, 0);

/** Words for what is missing. */
export interface Say {
	/** "3학점" */
	amount(amount: number, unit?: Unit): string;
	/** "2개 영역 더" */
	areas(count: number): string;
	/** "물리학/화학 중 1개" */
	some(names: string[], count: number): string;
	text(texts: Texts): string;
}

/** All that fits one of them. Categories only mean something together with their department, so these stay apart. */
function either(matches: Match[]): Match | undefined {
	if (matches.length < 2) return matches[0];
	if (matches.some(({ types, departments }) => types || departments)) return;
	const all = (key: 'codes' | 'prefixes' | 'titles') => matches.flatMap((match) => match[key] ?? []);
	return { codes: all('codes'), prefixes: all('prefixes'), titles: all('titles') };
}

/** Whether a row says which courses count. Those for the others are chosen by hand. */
export const countable = ({ match, all, groups }: Counted) => !!(match || all || groups);

/** Courses that count towards one row, and what it still needs. */
export class Slot {
	/** The requirement it belongs to. */
	readonly id: string;
	readonly row: Counted;
	/** Courses put into it, */
	used: Course[] = [];
	/** and those of other rows that are accepted as well. */
	shared: Course[] = [];
	/** The only departments in which the same title means the same course. */
	#own?: string[];
	/** Of `all`, what has its course, */
	#done = new Map<Item, Course>();
	/** and of `groups`, all of it. */
	#members: Course[][] = [];

	constructor(id: string, row: Counted, own?: string[]) {
		this.id = id;
		this.row = row;
		this.#own = own;
	}

	/** The same with nothing in it. */
	empty() {
		return new Slot(this.id, this.row, this.#own);
	}

	/** Whether the course is this one. A title is enough without a code, or in the same department. */
	#is(course: Course, item: Item) {
		if (item.code && course.code && sameCode(course.code, item.code)) return true;
		if (!sameTitle(course.title, item.title)) return false;
		if (!course.dept || course.place === this.id) return true;
		return this.#own ? this.#own.includes(course.dept) : !item.code;
	}

	/** How many areas of the groups after this one count for its `areas`. */
	#areas(at: number) {
		const { groups = [] } = this.row;
		const plain = (group: Group) => !group.credits && !group.courses && !group.areas;
		let end = at + 1;
		while (end < groups.length && plain(groups[end])) end++;
		return Array.from({ length: end - at - 1 }, (_, i) => at + 1 + i);
	}

	/** It asks for more areas than there are, as some of them are in other rows. */
	#impossible({ areas }: Group, at: number) {
		return !!areas && this.#areas(at).length < areas;
	}

	/** Groups that cannot be counted here. */
	get uncounted() {
		return (this.row.groups ?? []).filter((group, at) => this.#impossible(group, at));
	}

	#left(group: Group, at: number) {
		const members = this.#members[at] ?? [];
		return {
			credits: Math.max(0, (group.credits ?? 0) - creditsOf(members)),
			courses: Math.max(0, (group.courses ?? 0) - members.length),
			areas: group.areas && !this.#impossible(group, at) ? Math.max(0, group.areas - this.#areas(at).filter((area) => this.#members[area]?.length).length) : 0
		};
	}

	#isOpen(group: Group, at: number) {
		const { credits, courses, areas } = this.#left(group, at);
		return credits > 0 || courses > 0 || areas > 0;
	}

	get target(): number | null {
		const { credits, courses, all, groups } = this.row;
		if (credits || courses) return credits || courses!;
		if (all) return all.length;
		const amounts = groups?.map((group) => group.credits ?? 0) ?? [];
		return amounts.length && amounts.every((amount) => amount) ? amounts.reduce((sum, amount) => sum + amount) : null;
	}

	get unit(): Unit {
		const { credits, courses, all } = this.row;
		return !credits && (courses || all) ? 'courses' : undefined;
	}

	get counted() {
		return [...this.used, ...this.shared];
	}

	get earned() {
		if (this.unit && !this.row.courses) {
			const done = new Set(this.#done.values());
			const byHand = this.used.filter((course) => course.place === this.id && !done.has(course)).length;
			return Math.min(this.target!, this.#done.size + byHand);
		}
		return this.unit ? this.counted.length : creditsOf(this.counted);
	}

	/** Whether it is short of courses. One without a number never is. */
	get isOpen() {
		return this.target !== null && this.earned < this.target || this.#short > 0;
	}

	/** Courses to go, if the row asks for credits and for a number of courses. */
	get #short() {
		return Math.max(0, (this.row.courses ?? 0) - this.counted.length);
	}

	/** How much it needs a course: 3 for one that is asked for by name, down to 0 if it would only be too much. Undefined if it does not count here. */
	want(course: Course): number | undefined {
		const { match, all, groups = [], choose, equivalents } = this.row;
		if (equivalents?.some((codes) => codes.includes(course.code) && this.used.some((other) => codes.includes(other.code)))) return;
		const item = all?.filter((item) => this.#is(course, item));
		if (item?.some((item) => !this.#done.has(item))) return 3;
		const at = groups.flatMap((group, i) => (fits(course, group.of, this.#own) ? [i] : []));
		const open = groups.filter((group, i) => this.#isOpen(group, i)).length;
		const enough = choose !== undefined && groups.length - open >= choose;
		if (!enough && at.some((i) => this.#isOpen(groups[i], i))) return 2;
		if (match && fits(course, match, this.#own)) return this.isOpen ? 1 : 0;
		if (at.length) {
			// More of a group that is full only helps if the row asks for more than its groups.
			const asked = groups.reduce((sum, group) => sum + (group.credits ?? 0), 0);
			return this.isOpen && (this.target ?? 0) > asked && !this.unit ? 1 : 0;
		}
		return item?.length ? 0 : undefined;
	}

	add(course: Course) {
		this.used.push(course);
		this.#file(course);
	}

	/** Counts a course that another row has too. */
	share(course: Course) {
		const { also, groups = [] } = this.row;
		if (this.used.includes(course) || this.shared.includes(course) || !course.code) return;
		const accepts = (codes?: string[]) => codes?.some((code) => sameCode(code, course.code));
		const at = groups.findIndex((group, i) => accepts(group.also) && this.#isOpen(group, i));
		if (at < 0 && !(accepts(also) && this.isOpen)) return;
		this.shared.push(course);
		if (at >= 0) (this.#members[at] ??= []).push(course);
	}

	#file(course: Course) {
		const { all, groups = [] } = this.row;
		const items = all?.filter((item) => !this.#done.has(item) && this.#is(course, item)) ?? [];
		const item = items.find(({ code }) => code && sameCode(code, course.code)) ?? items[0];
		if (item) {
			this.#done.set(item, course);
			return;
		}
		const at = groups.flatMap((group, i) => (fits(course, group.of, this.#own) ? [i] : []));
		// It is in one group, and in the area of it that it belongs to.
		const first = at.find((i) => this.#isOpen(groups[i], i)) ?? at[0];
		if (first === undefined) return;
		(this.#members[first] ??= []).push(course);
		if (groups[first].areas) {
			const areas = this.#areas(first).filter((i) => at.includes(i));
			const area = areas.find((i) => !this.#members[i]?.length) ?? areas[0];
			if (area !== undefined) (this.#members[area] ??= []).push(course);
		}
	}

	/** What is missing beyond the plain amount. With a `label`, the amount too. */
	needs(say: Say, label?: string): Need[] {
		const { match, all = [], groups = [], choose } = this.row;
		const needs: Need[] = all.filter((item) => !this.#done.has(item))
			.map(({ code, title }) => ({ label: title, title, options: code ? [code] : [], match: { ...(code && { codes: [code] }), titles: [title] } }));
		const open = groups.flatMap((group, at) => (this.#isOpen(group, at) ? [{ group, at }] : []));
		const enough = choose !== undefined ? Math.max(0, choose - (groups.length - open.length)) : open.length;
		if (enough && enough < open.length) {
			const of = either(open.map(({ group }) => group.of));
			needs.push({ label: say.some(open.map(({ group }) => say.text(group.label)), enough), match: of });
		} else if (enough) {
			for (const { group, at } of open) {
				const { credits, courses, areas } = this.#left(group, at);
				const fresh = areas && !credits ? either(this.#areas(at).filter((i) => !this.#members[i]?.length).map((i) => groups[i].of)) : undefined;
				needs.push({ label: !credits && !courses ? say.areas(areas) : `${say.text(group.label)} ${credits ? say.amount(credits) : say.amount(courses, 'courses')}`, match: fresh ?? group.of });
			}
		}
		if (label && !needs.length) {
			const left = (this.target ?? 0) - this.earned;
			if (left > 0) needs.push({ label: `${label} ${say.amount(left, this.unit)}`, match });
		}
		// One course is what the credits say already.
		const enoughCredits = this.earned >= (this.target ?? 0);
		if (!needs.length && !this.unit && this.#short && (enoughCredits || this.row.courses! > 1)) needs.push({ label: `${label ? label + ' ' : ''}${say.amount(this.#short, 'courses')}`, match });
		return needs;
	}

	/** Courses that count by their title, although the list has another code. */
	get doubtful() {
		return [...this.#done].flatMap(([{ code }, course]) => (code && course.code && !sameCode(code, course.code) ? [course] : []));
	}
}
