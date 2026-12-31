import { CHECKED } from '../index.ts';
import type { Course, Requirement, Translate } from '../model.ts';
import type { Cited, Condition, DepartmentCohort, DepartmentRules, GeneralCohort, Graduation, MajorCredits, Row, Second, Texts } from './format.ts';
import { fits } from './match.ts';
import { countable, creditsOf, Slot, type Say, type Unit } from './slot.ts';

/** The second department is none of the list, so nothing is known about it. */
export const UNLISTED = '-';

export interface SchoolProfile {
	/** Of admission. */
	year: number;
	/** A key of the departments, */
	department: string;
	/** and one of the paths. */
	path: string;
	/** Key of the second department, `UNLISTED`, or empty as long as it is not chosen. */
	second: string;
}

/** What a card belongs to, which gives it its colour. */
export type Kind = 'required' | 'elective' | 'major' | 'second' | 'basics' | 'generalTotal' | 'general' | 'other';

export interface SchoolRequirement extends Requirement {
	kind: Kind;
	/** What the courses do not show. The student says when it is settled. */
	review: string[];
	/** Good to know, but nothing to settle. */
	asides: string[];
	settled: boolean;
	/** No course counts by itself, as the sources do not list any. */
	byHand: boolean;
	/** Its courses count towards other requirements too. */
	within: boolean;
	sources: Cited[];
}

export interface SchoolCondition extends Cited {
	/** What a tick is saved under. */
	id: string;
	label: string;
	detail?: string;
	/** There is no such condition here. */
	none: boolean;
	done: boolean;
}

export interface SchoolReport {
	rows: SchoolRequirement[];
	conditions: SchoolCondition[];
	total: number;
	/** Null if it is not known. */
	totalTarget: number | null;
	/** Credits to go, as far as that is known. */
	remaining: number;
	/** The path takes a second department, which is not chosen yet. */
	missingProgram: boolean;
	/** The total is that of a part of the degree only, so there is more to graduation than this. */
	partial: boolean;
	/** Courses that only count towards the total. */
	unassigned: Course[];
	/** What is not known at all. */
	review: string[];
	/** Of everything together. */
	sources: Cited[];
}

interface Plan {
	courses: Course[];
	/** Ids of the conditions that are met, and with `CHECKED` in front those of requirements that are settled. */
	ticks: string[];
}


export function cohortOf<T extends { from: number; to: number | null }>(cohorts: readonly T[] = [], year: number) {
	return cohorts.find(({ from, to }) => year >= from && year <= (to ?? Infinity));
}

/** The requirement that a row belongs to: all of a major are together. */
interface Card {
	id: string;
	kind: Kind;
	label: string;
	target: number | null;
	unit?: Unit;
	/** Where its courses are, most wanted first. */
	slots: Slot[];
	/** Takes what is left of its kind, even beyond what is needed. */
	pool?: (course: Course) => boolean;
	/** Those that its own department offers, not only accepts. */
	owns?: (course: Course) => boolean;
	/** Only takes that while it is short of credits. */
	strict?: boolean;
	/** Its lists name all it asks for, so other courses are no use to it before those. */
	listed?: boolean;
	/** Rows that count those courses again, for what they need. */
	rules: { slot: Slot; label?: string }[];
	/** These cards have their courses here as well. */
	includes?: (card: Card) => boolean;
	within?: boolean;
	review: string[];
	asides: string[];
	sources: Cited[];
}

const sum = (numbers: number[]) => numbers.reduce((total, number) => total + number, 0);

/** Whether a course counts for any of these rows. */
function listedIn(rows: Row[], own?: string[]) {
	const slots = rows.map((row) => new Slot('', row, own));
	return (course: Course) => slots.some((slot) => slot.want(course) !== undefined);
}

/** The last one of a course that was taken more than once. */
function latest(courses: Course[], key: (course: Course) => string) {
	return [...new Map([...courses].sort((a, b) => (a.semester < b.semester ? -1 : a.semester > b.semester ? 1 : 0)).map((course) => [key(course), course])).values()];
}

/** The rules of a university for one student. It is made once for a profile, and then counts any courses. */
export class SchoolRules {
	readonly graduation: Graduation;
	readonly profile: SchoolProfile;
	#t: Translate;
	#say: Say;
	#cards: Card[] = [];
	#conditions: Omit<SchoolCondition, 'done'>[] = [];
	#total: number | null;
	#partial: boolean;
	#sources: Cited[] = [];
	/** Courses that count again in another term. */
	#repeats: { matches: (course: Course) => boolean; group?: string }[];

	constructor(graduation: Graduation, profile: SchoolProfile, t: Translate) {
		this.graduation = graduation;
		this.profile = profile;
		this.#t = t;
		this.#say = {
			amount: (amount, unit) => (unit === 'courses' ? t(`${amount}과목`, `${amount} course${amount === 1 ? '' : 's'}`) : t(`${amount}학점`, `${amount} credit${amount === 1 ? '' : 's'}`)),
			areas: (count) => t(`${count}개 영역 더`, `${count} more area${count === 1 ? '' : 's'}`),
			some: (names, count) => t(`${names.join('/')} 중 ${count}개`, `${count} of ${names.join('/')}`),
			text: (texts) => this.text(texts)
		};
		const { year } = profile;
		const department = graduation.departments[profile.department];
		const cohort = cohortOf(department?.cohorts, year);
		const college = cohortOf(graduation.colleges?.[department?.college ?? '']?.cohorts, year);
		const common = cohortOf(graduation.common, year);
		this.#total = [cohort?.total, college?.total, common?.total].find((total) => total !== undefined) ?? null;
		this.#partial = !!cohort?.partial;

		// The rows of a department replace those of its college with the same id, and these the common ones.
		const general = cohort?.noGeneral ? [] : [...(common?.rows ?? []), ...(college?.rows ?? [])];
		const rows = [...new Map([...general, ...(cohort?.rows ?? [])].map((row) => [row.id, row])).values()];
		this.#repeats = rows.filter((row) => row.repeat).map((row) => ({
			matches: listedIn([row]),
			group: row.repeat === 'oncePerTerm' ? 'row/' + row.id : undefined
		}));
		this.#sources = [cohort, ...rows, ...(common?.conditions ?? [])].flatMap((cited) => (cited ? [{ source: cited.source, page: cited.page }] : []));

		this.#addMajor(department, cohort, rows);
		this.#addSecond(common, college);
		for (const part of ['basics', 'generalTotal', 'general', 'other', 'within'] as const) {
			for (const row of rows) if (row.part === part) this.#addRow(row, part === 'within' ? 'other' : part, department, part === 'within');
		}
		const conditions = new Map([...(common?.conditions ?? []), ...(college?.conditions ?? []), ...(cohort?.conditions ?? [])]
			.map((condition) => [condition.id, condition]));
		const kind = this.#secondKind;
		for (const condition of conditions.values()) {
			// Those for students of other departments are of no concern in one's own.
			if (!condition.only || (condition.only === kind && !cohort?.conditions?.includes(condition))) this.#addCondition(condition);
		}
		this.#conditions.sort((a, b) => Number(a.none) - Number(b.none));
	}

	text({ ko, en }: Texts) {
		return this.#t(ko, en ?? ko);
	}

	get #secondKind(): Second | undefined {
		const path = this.graduation.paths[this.profile.path];
		return path?.second ? (path.minor ? 'minor' : 'double') : undefined;
	}

	/** The label of a row, without that of the card it is in: "전공필수: 개론" below "전공필수". */
	#inside(card: Pick<Card, 'label'>, { label }: Pick<Row, 'label'>) {
		return this.text(label).replace(`${card.label}: `, '');
	}

	#note({ note, aside, unsure }: { note?: string; aside?: true; unsure?: true }, card: Card, label = '') {
		if (!note) return;
		const text = (label ? `${label}: ` : '') + note;
		if (aside) card.asides.push(text);
		else card.review.push(unsure ? this.#t('확인 필요', 'To be checked') + ': ' + text : text);
	}

	#card(card: Pick<Card, 'id' | 'kind' | 'label' | 'target'> & Partial<Card>): Card {
		const added = { slots: [], rules: [], review: [], asides: [], sources: [], ...card };
		this.#cards.push(added);
		return added;
	}

	/** Courses of the major itself, by department and category. Without categories, by department. */
	#ofMajor(department: DepartmentRules | undefined, required = false) {
		const { types } = this.graduation;
		const kinds = required ? types.required : types.major;
		return ({ dept, type, code }: Course) => {
			if (!department || (dept && !department.catalog.includes(dept))) return false;
			// By hand, only the category says that it is the major.
			return types.major.length ? kinds.includes(type) : !required && !!dept && !!code;
		};
	}

	#addRow(row: Row, kind: Kind, department: DepartmentRules | undefined, within = false) {
		const slot = new Slot(row.id, row, kind === 'basics' || within ? department?.catalog : undefined);
		const byHand = !countable(row);
		if (within && byHand) {
			// There is nothing to count and no place to put courses into.
			const host = this.#cards.find((card) => card.kind === 'elective' || card.kind === 'major') ?? this.#cards[0];
			host?.review.push([this.text(row.label), slot.target && this.#say.amount(slot.target, slot.unit), row.note].filter(Boolean).join(' · '));
			return;
		}
		const card = this.#card({
			id: row.id, kind, label: this.text(row.label), target: slot.target, unit: slot.unit, sources: [row], within: within || undefined,
			...(kind === 'generalTotal' ? {
				pool: (course: Course) => !!row.match && fits(course, row.match), includes: (other: Card) => other.kind === 'general'
			} : within ? { rules: [{ slot }] } : { slots: [slot] })
		});
		for (const group of slot.uncounted) card.review.push(this.text(group.label));
		this.#note(row, card);
	}

	#addMajor(department: DepartmentRules | undefined, cohort: DepartmentCohort | undefined, rows: Row[]) {
		const { t, paths } = { t: this.#t, paths: this.graduation.paths };
		const path = paths[this.profile.path];
		const credits: MajorCredits = cohort?.paths[this.profile.path] ?? {};
		const major = credits.major ?? (credits.required != null && credits.elective != null ? credits.required + credits.elective : null);
		const own = department?.catalog ?? [];
		const required = rows.filter((row) => row.part === 'required');
		const rules = rows.filter((row) => row.part === 'major');
		const isListed = listedIn([...required, ...rules], own);
		const ofMajor = this.#ofMajor(department);
		const least = credits.required ?? 0;
		const lists = required.filter(countable);
		const isSplit = major !== null && least > 0 && major > least && !!(lists.length || this.graduation.types.required.length);
		const sources = cohort ? [cohort] : [];
		const listed = sum(lists.map((row) => new Slot('', row).target && row.credits || 0));
		// With a second major there are fewer required courses, and nobody says which of the list.
		const isTooLong = !isSplit && major !== null && listed > major;

		let first: Card | undefined;
		if (isSplit) {
			first = this.#card({
				id: 'major.required', kind: 'required', label: t('전공필수', 'Major required'), target: least, sources: [...sources, ...required],
				slots: lists.map((row) => new Slot('major.required', row, own)), strict: true, pool: this.#ofMajor(department, true)
			});
			if (listed > least) {
				first.review.push(t(`목록 ${listed}학점 중 ${least}학점`, `${least} of the ${listed} credits listed`));
				// Not all of them are needed, but nobody says which.
				first.rules = [];
			} else {
				first.listed = listed === least;
				first.rules = lists.map((row) => ({ slot: new Slot('', row, own), label: lists.length > 1 || row.courses ? this.#inside(first!, row) : undefined }));
			}
		}
		const rest = this.#card({
			id: isSplit ? 'major.elective' : 'major', kind: isSplit ? 'elective' : 'major',
			label: isSplit ? t('전공선택', 'Major electives') : t('전공', 'Major'),
			target: isSplit ? credits.elective ?? major! - least : major, sources: [...sources, ...rules, ...(isSplit ? [] : required)],
			pool: (course) => ofMajor(course) || isListed(course), owns: ofMajor,
			rules: [...(isSplit || isTooLong ? [] : lists), ...rules].filter(countable).map((row) => ({ slot: new Slot('', row, own), label: this.text(row.label) }))
		});
		first ??= rest;
		if (isTooLong) rest.review.push(t(`필수과목 목록 ${listed}학점 중 ${major}학점`, `${major} of the ${listed} credits of required courses listed`));
		if (!isSplit && least > 0 && major !== least) rest.review.push(t(`전공필수 ${least}학점 포함`, `Including ${least} credits of required courses`));
		const minimum = rows.find((row) => row.part === 'majorTotal');
		if (major === null && minimum?.credits) rest.review.push(`${this.text(minimum.label)} ${this.#say.amount(minimum.credits)}`);
		if (cohort) this.#note(cohort, first);
		if (path) this.#note({ note: path.note, ...(path.unsure ? { unsure: true } : { aside: true }) }, first);
		for (const row of required) this.#note(row, first, required.length > 1 ? this.#inside(first, row) : '');
		for (const row of rules) {
			if (countable(row)) this.#note(row, rest, this.text(row.label));
			else {
				const amounts = [row.credits && this.#say.amount(row.credits), row.courses && this.#say.amount(row.courses, 'courses')].filter(Boolean).join(' · ');
				rest.review.push(`${this.text(row.label)} ${amounts}${row.note ? `: ${row.note}` : ''}`);
			}
		}
		for (const row of required) if (!countable(row)) first.review.push(`${this.text(row.label)}${row.credits ? ' ' + this.#say.amount(row.credits) : ''}`);
	}

	#addSecond(common: GeneralCohort | undefined, college: GeneralCohort | undefined) {
		const kind = this.#secondKind;
		const { second, year } = this.profile;
		if (!kind || !second) return;
		const t = this.#t;
		const department = this.graduation.departments[second];
		const cohort = cohortOf(department?.cohorts, year);
		const credits = kind === 'minor' ? cohort?.asMinor : cohort?.asDouble;
		const name = this.text(this.graduation.paths[this.profile.path].name).replace(/( 병행)?\s*\(.*\)$/, '');
		const own = department?.catalog ?? [];
		const rows = cohort?.rows ?? [];
		const lists = rows.filter((row) => row.part === 'required' && countable(row));
		const ofMajor = this.#ofMajor(department);
		const isListed = listedIn(lists, own);
		const card = this.#card({
			id: 'second', kind: 'second', label: department ? `${name}: ${this.text(department.name)}` : name, target: credits?.major ?? null,
			sources: cohort ? [cohort] : [],
			pool: (course) => ofMajor(course) || isListed(course), owns: ofMajor
		});
		if (cohort) this.#note(cohort, card);
		const least = credits?.required ?? 0;
		// What the first major there needs is only known to hold here too if it is as much.
		if (least && sum(lists.map((row) => row.credits ?? 0)) === least) card.rules = lists.map((row) => ({ slot: new Slot('', row, own) }));
		else if (least && this.graduation.types.required.length) {
			const match = { types: this.graduation.types.required, departments: own };
			card.rules = [{ slot: new Slot('', { credits: least, match }, own), label: t('전공필수', 'Major required') }];
		} else if (least) card.review.push(t(`전공필수 ${least}학점 포함`, `Including ${least} credits of required courses`));
		else if (credits && !cohort?.conditions?.some((condition) => condition.only === kind)) {
			card.review.push(t('필수과목은 학과 확인', 'Required courses: ask the department'));
		}
		for (const row of rows) {
			if (row.part !== 'second' || (row.only && row.only !== kind)) continue;
			this.#addRow({ ...row, id: 'second.' + row.id }, 'second', department, true);
		}
		const general = [...(common?.conditions ?? []), ...(college?.conditions ?? [])];
		for (const condition of cohort?.conditions ?? []) {
			if (condition.only === kind && !general.includes(condition)) this.#addCondition(condition, department);
		}
	}

	#addCondition({ id, label, detail, none, source, page }: Condition, department?: DepartmentRules) {
		this.#conditions.push({
			id: department ? 'second.' + id : id, label: (department ? this.text(department.name) + ' · ' : '') + this.text(label),
			detail: detail && this.text(detail), none: !!none, source, page
		});
	}

	/** Attempts at the same course share a key. Seminars on different subjects, "세미나: 주제", are different courses. */
	key(course: Course) {
		const { code, title, semester } = course;
		if (!code) return 'title/' + title;
		const repeat = this.#repeats.find(({ matches }) => matches(course));
		if (repeat) return `${repeat.group ?? code}/${semester}`;
		return code + (title.match(/: .+$/)?.[0] ?? '');
	}

	/** What the text behind a tick is, so that one is not taken for another. */
	get promises() {
		return new Map([
			...this.#conditions.map(({ id, label, detail }) => [id, label + detail] as const),
			...this.#cards.map(({ id, review }) => [CHECKED + id, review.join()] as const)
		]);
	}

	/** What the catalogs call the department. */
	get ownDepartments() {
		return this.graduation.departments[this.profile.department]?.catalog ?? [];
	}

	/** The cards that courses can be put into, by hand too. */
	get places() {
		return this.#cards.filter((card) => !card.within).map(({ id, label }) => ({ id, label }));
	}

	/** Puts each course into the requirement that needs it most. */
	#assign(courses: Course[]) {
		const cards = this.#cards.map((card) => ({ card, slots: card.slots.map((slot) => slot.empty()), used: [] as Course[] }));
		type Filled = (typeof cards)[number];
		const earned = ({ used }: Filled) => creditsOf(used);
		const wants = (at: Filled, course: Course) => {
			const { card, slots } = at;
			if (card.within) return;
			const full = card.strict && earned(at) >= card.target!;
			let best: { want: number; slot?: Slot } | undefined;
			if (!full) {
				for (const slot of slots) {
					const want = slot.want(course);
					// A list never takes more than it needs, but what is by hand decides itself.
					if (want && (!best || want > best.want)) best = { want, slot };
				}
			}
			if (!best && !full && !card.listed && card.pool?.(course)) {
				const taken = card.includes ? sum(cards.filter((other) => card.includes!(other.card)).map(earned)) : 0;
				best = { want: card.target !== null && earned(at) + taken >= card.target ? 0 : 1 };
			}
			return best;
		};
		const put = (at: Filled, course: Course, slot?: Slot) => {
			slot?.add(course);
			at.used.push(course);
		};
		const waiting: Course[] = [];
		for (const course of courses) {
			const at = course.place ? cards.find(({ card }) => card.id === course.place && !card.within) : undefined;
			if (!at) waiting.push(course);
			else {
				const slots = at.slots.map((slot) => ({ slot, want: slot.want(course) ?? -1 })).sort((a, b) => b.want - a.want);
				put(at, course, slots[0]?.want > 0 ? slots[0].slot : at.card.pool ? undefined : slots[0]?.slot);
			}
		}
		// Those with the fewest places to go choose first, so that they do not find them taken.
		const choices = new Map(waiting.map((course) => [course, cards.filter((at) => wants(at, course)).length]));
		const unassigned: Course[] = [];
		// A major that only accepts a course leaves it to the one whose department offers it.
		const isGuest = (at: Filled, other: Filled, course: Course) => !!at.card.owns && !at.card.owns(course) && !!other.card.owns?.(course);
		for (const course of waiting.sort((a, b) => choices.get(a)! - choices.get(b)!)) {
			let best: { at: Filled; want: number; slot?: Slot } | undefined;
			for (const at of cards) {
				const found = wants(at, course);
				// What a part of general education needs is in its total anyway.
				if (found && (!best || found.want > best.want || (found.want === best.want && (best.at.card.includes?.(at.card) || isGuest(best.at, at, course))))) best = { at, ...found };
			}
			if (best) put(best.at, course, best.slot);
			else unassigned.push(course);
		}
		// The credits of the lists may fall short of what they were once worth. Then others of the category make up for it.
		const required = cards.find(({ card, slots }) => card.listed && !slots.some((slot) => slot.needs(this.#say).length));
		const elective = cards.find(({ card }) => card.kind === 'elective');
		for (const course of required && elective ? [...elective.used] : []) {
			if (earned(required!) >= required!.card.target! || course.place || !required!.card.pool!(course)) continue;
			elective!.used.splice(elective!.used.indexOf(course), 1);
			required!.used.push(course);
		}
		return { cards, unassigned };
	}

	/** The requirement that a course counts towards if nothing else was taken, or `other`. */
	category(course: Course) {
		const { cards } = this.#assign([course]);
		return cards.find(({ used }) => used.length)?.card.id ?? 'other';
	}

	/** Whether a course can count towards a requirement. */
	accepts(id: string, course: Course): boolean {
		const card = this.#cards.find((card) => card.id === id);
		return !!card && ([...card.slots, ...card.rules.map(({ slot }) => slot)].some((slot) => slot.want(course) !== undefined) || !!card.pool?.(course)
			|| !!card.includes && this.#cards.some((other) => card.includes!(other) && this.accepts(other.id, course)));
	}

	evaluate({ courses, ticks }: Plan): SchoolReport {
		const t = this.#t;
		const counted = latest(courses, (course) => this.key(course));
		const { cards, unassigned } = this.#assign(counted);
		const major = cards.flatMap(({ card, used }) => (['required', 'elective', 'major'].includes(card.kind) ? used : []));
		const rows = cards.map(({ card, slots, used: own }): SchoolRequirement => {
			let used = card.includes ? [...cards.flatMap((other) => (card.includes!(other.card) ? other.used : [])), ...own] : own;
			const { asides, sources, id, kind, label, target, unit } = card;
			const review = [...card.review];
			// Parts of a major look at all courses of it, and what is within others at every course.
			const pool = card.within ? counted : kind === 'second' ? used : major;
			const rules = card.rules.map(({ slot, label }) => {
				const filled = slot.empty();
				for (const course of pool) if (filled.want(course) !== undefined) filled.add(course);
				return { filled, label };
			});
			for (const slot of card.kind === 'required' ? [] : slots) for (const course of counted) slot.share(course);
			const shared = kind === 'required' ? [] : slots.flatMap((slot) => slot.shared);
			used = card.within ? rules.flatMap(({ filled }) => filled.used) : [...used, ...shared];
			const doubtful = [...new Set([...slots, ...rules.map(({ filled }) => filled)].flatMap((slot) => slot.doubtful))];
			if (doubtful.length) {
				review.push(t('목록과 과목코드가 다른 과목: ', 'Other course codes than listed: ') + doubtful.map(({ title, code }) => `${title} (${code})`).join(', '));
			}
			let needs = [...(kind === 'required' ? [] : slots).flatMap((slot) => slot.needs(this.#say)),
				...rules.flatMap(({ filled, label }) => filled.needs(this.#say, card.within ? undefined : label))];
			const earned = card.within ? rules[0].filled.earned : slots.length === 1 && kind !== 'required' ? slots[0].earned : creditsOf(used);
			const settled = ticks.includes(CHECKED + id);
			// Only the student knows what a course that was put here is instead of.
			if (needs.length && target !== null && earned >= target && own.some((course) => course.place === id)) {
				review.push(t(`직접 지정한 과목으로 충족한 것 확인: ${needs.map(({ label }) => label).join(', ')}`,
					`Met by the courses you put here: ${needs.map(({ label }) => label).join(', ')}`));
				if (settled) needs = [];
			}
			return {
				id, kind, label, target, unknown: target === null, unit: unit && 'courses', sources, asides, review, used, earned,
				needs: needs.filter((need, i) => needs.findIndex((other) => other.label === need.label) === i),
				settled, within: !!card.within,
				byHand: !card.pool && !card.within && !card.slots.some(({ row }) => countable(row))
			};
		});
		// The last required course often is more than was needed, and the rest of its credits are elective ones.
		const [required, elective] = [rows.find((row) => row.kind === 'required'), rows.find((row) => row.kind === 'elective')];
		if (required && elective && required.earned > required.target!) {
			elective.earned += required.earned - required.target!;
			required.earned = required.target!;
		}
		const total = creditsOf(counted);
		const review = [
			...(this.#total === null ? [t('졸업학점 자료 없음', 'No data on the credits for graduation')] : []),
			...rows.filter((row) => row.target === null).map(({ label }) => t(`${label} 학점 자료 없음`, `No data on the credits of ${label}`)),
			...(this.#partial ? [t('총학점은 졸업이 아닌 과정 수료 기준', 'The total is for a part of the degree only')] : [])
		];
		return {
			review, rows, conditions: this.#conditions.map((condition) => ({ ...condition, done: ticks.includes(condition.id) })),
			total, totalTarget: this.#total, remaining: Math.max(0, (this.#total ?? 0) - total),
			missingProgram: !!this.#secondKind && !this.profile.second, partial: this.#partial, unassigned, sources: this.#sources
		};
	}
}

/** Still needs courses or credits. */
export const outstanding = ({ target, earned, needs }: Requirement) => target !== null && (earned < target || needs.length > 0);

/** Has enough, as far as that can be counted, but something is not known or not settled. */
export const doubtful = (row: SchoolRequirement) => !outstanding(row) && (row.target === null || (row.review.length > 0 && !row.settled));
