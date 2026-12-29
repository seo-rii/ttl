import { Words } from '../../core/codes.ts';
import { chooseNumber, evenly, fromText, pack, powers, toText, unpack, type Choose } from '../../core/pack.ts';
import type { Offering } from '../index.ts';
import { deflate, digest, inflate, STEP, termAt, termNumber } from '../link.ts';
import type { Course } from '../model.ts';
import type { SharedPlan } from '../rules.ts';
import type { SchoolProfile } from './evaluate.ts';
import type { Graduation } from './format.ts';
import { tidyProfile, validPlan, type SchoolPlan } from './storage.ts';

/*
 * A plan as the hash of a link, which no server ever sees. A course of the catalog is only its code and term, and the
 * rest of its record comes from the catalog of whoever opens the link. Courses entered by hand carry their own data.
 * The weights and the order of what `describe()` chooses are the format.
 */
interface Listed {
	semester: string;
	code: string;
	/** The digest of its title, if other courses have its code too. */
	title?: number;
	place: string;
}
interface Contents {
	year: number;
	/** Department, path and second department. */
	profile: string[];
	listed: Listed[];
	ticks: string[];
	own: Uint8Array<ArrayBuffer>;
}

/* Links come from anyone. These are far more than any real plan needs. */
const MAX_OWN = 40_000;
const MAX_HASH = 40_000;
const MAX_COURSES = 500;
const MAX_TICKS = 200;

/** Another format can follow this one. */
const VERSION = powers('70');
const YEAR = evenly(100);
const PLAIN = powers('50');
const DIGEST = evenly(1024);
const BYTE = evenly(256);

function describe(choose: Choose, plan?: Contents): Contents {
	if (choose(VERSION, 0)) throw new Error('Not a plan');
	const names = new Words(choose);
	const codes = new Words(choose);
	const year = 2000 + choose(YEAR, (plan?.year ?? 2000) - 2000);
	const profile = [0, 1, 2].map((i) => names.next(plan?.profile[i]));
	const listed: Listed[] = [];
	const semesters = [...new Set(plan?.listed.map(({ semester }) => semester))].sort();
	let number = termNumber(`${year}_1`) - 2;
	for (;;) {
		const next = semesters.shift();
		const step = choose(STEP, next ? ((termNumber(next) - number + 400) % 400) + 1 : 0);
		if (!step) break;
		number = (number + step - 1) % 400;
		const semester = termAt(number);
		const before = listed.length;
		const given = plan?.listed.filter((course) => course.semester === semester).sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0)) ?? [];
		for (let code = ''; (code = codes.next(given[0]?.code)); ) {
			const { title, place = '' } = given.shift() ?? {};
			listed.push({
				semester, code,
				title: choose(PLAIN, title === undefined ? 0 : 1) ? choose(DIGEST, title) : undefined,
				place: choose(PLAIN, place ? 1 : 0) ? names.next(place) : ''
			});
			if (listed.length > MAX_COURSES) throw new Error('Too long');
		}
		if (listed.length === before) throw new Error('Empty term');
	}
	const ticks: string[] = [];
	for (let tick = ''; (tick = names.next(plan?.ticks[ticks.length])); ) {
		ticks.push(tick);
		if (ticks.length > MAX_TICKS) throw new Error('Too long');
	}
	const size = choose(PLAIN, plan?.own.length ? 1 : 0) ? chooseNumber(choose, plan?.own.length) : 0;
	if (size > MAX_OWN) throw new Error('Too long');
	return { year, profile, listed, ticks, own: Uint8Array.from({ length: size }, (_, i) => choose(BYTE, plan?.own[i])) };
}

/** The records of a code in a term. For a term without a catalog, those of the newest one that has it. */
function recordsOf(offerings: Offering[], code: string, term: string) {
	const records = offerings.filter((offering) => offering.code === code);
	const then = records.filter(({ semesters }) => semesters.includes(term));
	return then.length ? then : records.filter(({ semesters }) => semesters[0] === records[0].semesters[0]);
}

/** How to find a course in the catalog again, if what is found there is the same in every respect. */
function reference({ code, semester, place = '', ...course }: Course, offerings: Offering[]): Listed | undefined {
	const records = recordsOf(offerings, code, semester);
	const title = records.length > 1 ? digest(course.title) : undefined;
	const record = records.find((record) => title === undefined || digest(record.title) === title);
	if (!record || (['title', 'type', 'credit', 'dept'] as const).some((key) => record[key] !== course[key])) return;
	return { semester, code, title, place };
}

export async function encodePlan({ profile, courses, ticks = [] }: SchoolPlan, offerings: Offering[]) {
	const listed: Listed[] = [];
	const own: unknown[] = [];
	for (const course of courses) {
		const { code, semester, title, type, credit, dept = '', place = '' } = course;
		const found = code ? reference(course, offerings) : undefined;
		if (found) listed.push(found);
		else own.push([code, semester, title, type, credit, dept, place]);
	}
	const contents: Contents = {
		year: profile.year, profile: [profile.department, profile.path, profile.second], listed, ticks: ticks.filter(Boolean),
		own: own.length ? await deflate(JSON.stringify(own)) : new Uint8Array()
	};
	return toText(pack((choose) => describe(choose, contents)));
}

/** The plan in a share hash, with or without the leading `#`. Null for anything that is not one. */
export async function decodePlan(graduation: Graduation, hash: string, offerings: Offering[], key: (course: Course, profile: SchoolProfile) => string): Promise<SharedPlan<SchoolProfile> | null> {
	const payload = hash.replace(/^#/, '');
	if (payload.length > MAX_HASH) return null;
	try {
		const packed = fromText(payload);
		if (packed === undefined) return null;
		const { year, profile: [department, path, second], listed, ticks, own } = unpack(packed, describe);
		const plan: SchoolPlan = { profile: { year, department, path, second }, courses: [], ticks };
		if (!validPlan(graduation, plan)) return null;
		const missing: string[] = [];
		for (const { semester, code, title, place } of listed) {
			const record = offerings.some((offering) => offering.code === code)
				&& recordsOf(offerings, code, semester).find((record) => title === undefined || digest(record.title) === title);
			if (record) {
				const { semesters, ...course } = record;
				plan.courses.push({ ...course, semester, ...(place && { place }) });
			} else missing.push(code);
		}
		if (own.length) {
			for (const [code, semester, title, type, credit, dept, place] of JSON.parse(await inflate(own))) {
				plan.courses.push({ code, title, type, credit, au: 0, semester, ...(dept && { dept }), ...(place && { place }) });
			}
		}
		if (plan.courses.length > MAX_COURSES || !validPlan(graduation, plan)) return null;
		const profile = tidyProfile(graduation, plan.profile);
		// A plan has every course once, and its lists rely on that.
		const courses = [...new Map(plan.courses.map((course) => [key(course, profile), course])).values()];
		return { profile, courses, ticks, missing };
	} catch {
		return null;
	}
}
