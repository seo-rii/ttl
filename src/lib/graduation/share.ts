import { Codes, chooseTerm } from '../core/codes.ts';
import { pageUrl } from '../core/links.ts';
import { chooseNumber, evenly, fromText, pack, powers, toText, unpack, type Choose } from '../core/pack.ts';
import { courseKey, type Offering } from './catalog.ts';
import { minorPrograms, type Course, type Department, type MinorProgram, type Path } from './model.ts';
import { programKey } from './simulator.ts';
import { validPlan, type Plan } from './storage.ts';

/*
 * A plan as the hash of a link, which browsers keep to themselves: no server ever sees it. A QR code
 * has to hold it too, so a course of the catalog is only its code and term, e.g. `CS20004` in
 * `2025_1`, and the rest of its record comes from the catalog of whoever opens the link. Courses
 * entered by hand carry their own data.
 *
 *   version 1: 1 + base32(deflate(JSON.stringify([profile, listed, own courses])))
 *   version 2: 2 + [base32(deflate(JSON.stringify(own courses))) + '-'] + packed profile and listed
 *   version 3: the profile, listed and deflate(JSON.stringify(own courses)), all packed by `describe()`
 *
 * Only the shortest version 3 is still written.
 */
type SharedProfile = [
	year: number, term: number, major: string, path: Path, program: string, curriculum: string, international: number, talent: number
];
/** A course of the catalog, and the digest of its title if other special topics have its code too. */
interface Listed {
	semester: string;
	code: string;
	topic?: number;
	preferred: boolean;
}
type Contents = [profile: SharedProfile, listed: Listed[], own: Uint8Array<ArrayBuffer>];

/** Links hold a place in this list, so new paths go to its end. */
const PATHS: Path[] = ['undecided', 'advanced', 'minor', 'double', 'flexible', 'ai', 'semiconductor'];

/* Links come from anyone. These are far more than any real plan needs. */
const MAX_HASH = 40_000;
const MAX_TEXT = 200_000;
const MAX_COURSES = 500;

export interface SharedPlan extends Plan {
	/** Codes of courses that are not in this catalog. They are left out. */
	missing: string[];
}

/* The weights of version 3, which are part of the format as well. */
/** There is room for 16 paths. */
const PATH = powers('4334222000000000');
const CURRICULUM = powers('10');
const FLAG = powers('40');
/** The end of the plan, or 0 to 399 terms after the last one: mostly two, from one spring or fall to the next. */
const STEP = powers('7269463'.padEnd(401, '0'));
/** Special topics mostly share their code with others of the same term. */
const SPECIAL = powers('02');
const PLAIN = powers('60');
const PREFERRED = powers('50');
const TOPIC = evenly(1024);
const OWN = powers('30');
const BYTE = evenly(256);

/** Terms from 2000 to 2099, counted. */
const termNumber = (term: string) => (Number(term.slice(0, 4)) - 2000) * 4 + Number(term.slice(5)) - 1;
const termAt = (number: number) => `${2000 + Math.floor(number / 4)}_${(number % 4) + 1}`;

function describeProfile(choose: Choose, codes: Codes, profile?: SharedProfile): SharedProfile {
	const [year, term, major, path, program, curriculum, international, talent] = profile ?? [];
	const admission = chooseTerm(choose, `${year}_${term}`);
	const department = codes.department(major);
	const chosen = PATHS[choose(PATH, PATHS.indexOf(path!))];
	const second = chosen === 'minor' || chosen === 'double';
	return [
		Number(admission.slice(0, 4)), Number(admission.slice(5)), department, chosen,
		second ? codes.department(program) : '',
		second && choose(CURRICULUM, curriculum ? 1 : 0) ? chooseTerm(choose, curriculum) : '',
		choose(FLAG, international), choose(FLAG, talent)
	];
}

/** Version 3. The terms are in order, and so are the codes in each of them, as that takes the least room. */
function describe(choose: Choose, plan?: Contents): Contents {
	const [givenProfile, givenCourses = [], givenOwn] = plan ?? [];
	const codes = new Codes(choose);
	const profile = describeProfile(choose, codes, givenProfile);
	const courses: Listed[] = [];
	const semesters = [...new Set(givenCourses.map(({ semester }) => semester))].sort();
	// The first courses are mostly from the term of admission.
	let number = termNumber(`${profile[0]}_${profile[1]}`) - 2;
	for (;;) {
		const next = semesters.shift();
		const step = choose(STEP, next ? ((termNumber(next) - number + 400) % 400) + 1 : 0);
		if (!step) break;
		number = (number + step - 1) % 400;
		const semester = termAt(number);
		const before = courses.length;
		const given = codes.sort(givenCourses.filter((course) => course.semester === semester));
		for (let code = ''; (code = codes.next(given[0]?.code, code)); ) {
			const { topic, preferred } = given.shift() ?? {};
			courses.push({
				semester, code,
				topic: choose(/\.\d99/.test(code) ? SPECIAL : PLAIN, topic === undefined ? 0 : 1) ? choose(TOPIC, topic) : undefined,
				preferred: !!choose(PREFERRED, preferred ? 1 : 0)
			});
			if (courses.length > MAX_COURSES) throw new Error('Too long');
		}
		if (courses.length === before) throw new Error('Empty term');
	}
	const size = choose(OWN, givenOwn?.length ? 1 : 0) ? chooseNumber(choose, givenOwn?.length) : 0;
	if (size > MAX_HASH) throw new Error('Too long');
	return [profile, courses, Uint8Array.from({ length: size }, (_, i) => choose(BYTE, givenOwn?.[i]))];
}

function fromBase32(text: string) {
	const bytes = new Uint8Array(Math.floor((text.length * 5) / 8));
	let length = 0;
	let rest = 0;
	let bits = 0;
	for (const char of text) {
		const value = parseInt(char, 32);
		if (Number.isNaN(value)) throw new Error('Not base32');
		rest = (rest << 5) | value;
		bits += 5;
		if (bits < 8) continue;
		bits -= 8;
		bytes[length++] = rest >> bits;
		rest &= (1 << bits) - 1;
	}
	return bytes;
}

/** Version 2: many small numbers in one large one, in base 36. */
function unpackSecond(text: string): [profile: SharedProfile, listed: Record<string, string>] {
	let packed = 0n;
	for (const char of text) packed = packed * 36n + BigInt(parseInt(char, 36));
	const take = (limit: number) => {
		const value = Number(packed % BigInt(limit));
		packed /= BigInt(limit);
		return value;
	};
	const takeTerm = (): [year: number, term: number] => [2000 + take(100), take(4) + 1];
	const takeLetters = () => {
		let letters = '';
		for (let value; (value = take(59)); ) letters += String.fromCharCode(64 + value);
		return letters;
	};
	const profile: SharedProfile = [...takeTerm(), takeLetters(), PATHS[take(16)], takeLetters(), take(2) ? takeTerm().join('_') : '', take(2), take(2)];
	const listed: Record<string, string> = {};
	const prefixes: string[] = [];
	let semester = '';
	for (let kind; (kind = take(5)); ) {
		if (kind % 2 === 0) semester = takeTerm().join('_');
		const known = take(prefixes.length + 1);
		const prefix = (prefixes[known] ??= takeLetters());
		const number = String(take(100_000)).padStart(5, '0');
		const marks = kind > 2 ? take(4) : 0;
		const topic = marks & 2 ? '-' + take(1024).toString(32).padStart(2, '0') : '';
		listed[semester] = (listed[semester] ?? '') + prefix + number + topic + (marks & 1 ? '*' : '');
	}
	if (packed) throw new Error('Too long');
	return [profile, listed];
}

/** The courses of versions 1 and 2, with all codes of a term in one text. In `CS20004CS49900-gq*`, `gq` is a special topic and `*` a preference. */
function parseListed(listed: Record<string, string>): Listed[] {
	return Object.entries(listed).flatMap(([semester, codes]) => {
		if (!/^(?:[A-Za-z]+\d{5}(?:-[\da-v]{2})?\*?)+$/.test(codes)) throw new Error('Not a list of codes');
		return Array.from(codes.matchAll(/([A-Za-z]+)(\d{5})(?:-(..))?(\*?)/g), ([, prefix, number, topic, star]) =>
			({ semester, code: `${prefix}.${number}`, topic: topic ? parseInt(topic, 32) : undefined, preferred: !!star }));
	});
}

async function deflate(text: string) {
	const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'));
	return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Stops early, as a few bytes can expand to gigabytes. */
async function inflate(bytes: Uint8Array<ArrayBuffer>) {
	const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
	const decoder = new TextDecoder('utf-8', { fatal: true });
	let text = '';
	for (;;) {
		const { done, value } = await reader.read();
		if (done) return text + decoder.decode();
		text += decoder.decode(value, { stream: true });
		if (text.length > MAX_TEXT) {
			await reader.cancel();
			throw new Error('Too long');
		}
	}
}

/** A number below 1024 that tells apart the few special topics which share a code in one term. */
function digest(title: string) {
	let hash = 0;
	for (const char of title) hash = (hash * 31 + char.codePointAt(0)!) % 1024;
	return hash;
}

function offeredIn(offerings: Offering[], code: string, term: string) {
	return offerings.filter((offering) => offering.code === code && offering.semesters.includes(term));
}

/** How to find a course in the catalog again, if what is found there is the same in every respect. */
function reference({ code, semester, old, ...course }: Course, offerings: Offering[]) {
	if (!/^[A-Za-z]+\.\d{5}$/.test(code)) return;
	const records = offeredIn(offerings, code, semester);
	const topic = records.length > 1 ? digest(course.title) : undefined;
	const record = topic === undefined ? records[0] : records.find(({ title }) => digest(title) === topic);
	if (!record || (record.old ?? '') !== (old ?? '')) return;
	if ((['title', 'type', 'credit', 'au'] as const).some((key) => record[key] !== course[key])) return;
	return { semester, code, topic };
}

export async function encodePlan({ profile, courses }: Plan, offerings: Offering[]) {
	const { year, term, major, path, secondary, minorProgram, secondaryYear, secondaryTerm, international, talent } = profile;
	// Choices that are left over from another kind of program are nobody's business.
	const second = path === 'minor' || path === 'double';
	const program = second ? minorProgram ?? secondary : '';
	const curriculum = second && secondaryYear ? secondaryYear + '_' + secondaryTerm : '';
	const key = programKey(profile);
	const listed: Listed[] = [];
	const own: unknown[] = [];
	for (const course of courses) {
		const { code, semester, title, type, credit, au, old } = course;
		const preferred = !!key && course.preferredProgram === key;
		const found = reference(course, offerings);
		if (found) listed.push({ ...found, preferred });
		else own.push([code, semester, title, type, credit, au, old ?? '', +preferred]);
	}
	const contents: Contents = [
		[year, term, major, path, program, curriculum, +international, +talent], listed,
		own.length ? await deflate(JSON.stringify(own)) : new Uint8Array()
	];
	return toText(pack((choose) => describe(choose, contents)));
}

/** What a link of any version holds, not checked yet. */
async function read(payload: string): Promise<[profile: SharedProfile, listed: Listed[], own: any[]]> {
	const parse = async (deflated: Uint8Array<ArrayBuffer>) => JSON.parse(await inflate(deflated));
	const packed = fromText(payload);
	if (packed !== undefined) {
		const [profile, listed, own] = unpack(packed, describe);
		return [profile, listed, own.length ? await parse(own) : []];
	}
	const version = payload[0];
	if (version === '1') {
		const [profile, listed, own] = await parse(fromBase32(payload.slice(1)));
		return [profile, parseListed(listed), own];
	}
	if (version !== '2') throw new Error('Not a plan');
	const parts = payload.slice(1).split('-');
	const [profile, listed] = unpackSecond(parts.pop()!);
	return [profile, parseListed(listed), parts.length ? await parse(fromBase32(parts.join('-'))) : []];
}

/** The plan in a share hash, with or without the leading `#`. Null for anything that is not one. */
export async function decodePlan(hash: string, offerings: Offering[]): Promise<SharedPlan | null> {
	const payload = hash.replace(/^#/, '');
	if (payload.length > MAX_HASH) return null;
	try {
		const [profile, listed, own] = await read(payload);
		const [year, term, major, path, program, curriculum, international, talent] = profile;
		const minor = Object.hasOwn(minorPrograms, program);
		const plan: Plan = {
			profile: {
				year, term: term as 1 | 3, major: String(major) as Department, path,
				secondary: program && !minor ? String(program) as Department : major === 'EE' ? 'CS' : 'EE',
				...(minor && { minorProgram: String(program) as MinorProgram }),
				...(curriculum && { secondaryYear: Number(curriculum.slice(0, 4)), secondaryTerm: Number(curriculum.slice(5)) as 1 | 3 }),
				international: !!international, talent: !!talent
			},
			courses: []
		};
		// The profile first: the key of its program depends on it.
		if (!validPlan(plan)) return null;
		const preferredProgram = programKey(plan.profile) || undefined;
		const missing: string[] = [];
		for (const { semester, code, topic, preferred } of listed) {
			const record = offeredIn(offerings, code, semester).find(({ title }) => topic === undefined || digest(title) === topic);
			if (record) {
				const { semesters, ...course } = record;
				plan.courses.push({ ...course, semester, ...(preferred && { preferredProgram }) });
			} else missing.push(code);
		}
		for (const [code, semester, title, type, credit, au, old, preferred] of own) {
			// What the form for such courses allows, and a year that the term menu can show.
			if (credit > 66 || au > 9 || !/^20\d\d_[1-4]$/.test(semester)) return null;
			plan.courses.push({
				code, title, type, credit, au, semester, subtitle: title.match(/<(.+)>/)?.[1],
				...(old && { old }), ...(preferred && { preferredProgram })
			});
		}
		if (plan.courses.length > MAX_COURSES || !validPlan(plan)) return null;
		// A plan has every course once, and its lists rely on that.
		const courses = [...new Map(plan.courses.map((course) => [courseKey(course), course])).values()];
		return { ...plan, courses, missing };
	} catch {
		return null;
	}
}

export async function planUrl(plan: Plan, offerings: Offering[]) {
	return `${pageUrl('kaist', '/plan')}#${await encodePlan(plan, offerings)}`;
}
