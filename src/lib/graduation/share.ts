import { SITE_URL } from '../core/links.ts';
import { courseKey, type Offering } from './catalog.ts';
import { minorPrograms, type Course, type Department, type MinorProgram } from './model.ts';
import { programKey } from './simulator.ts';
import { validPlan, type Plan } from './storage.ts';

/*
 * A plan as the hash of a link, which browsers keep to themselves: no server ever sees it. A QR code
 * has to hold it too, so a course of the catalog is only its code and term, e.g. `CS20004` in
 * `2025_1`, and the rest of its record comes from the catalog of whoever opens the link. Courses
 * entered by hand carry their own data.
 *
 *   version + base32(deflate(JSON.stringify([profile, { term: codes }, own courses])))
 */
const VERSION = '1';

/* Links come from anyone. These are far more than any real plan needs. */
const MAX_HASH = 40_000;
const MAX_TEXT = 200_000;
const MAX_COURSES = 500;

export interface SharedPlan extends Plan {
	/** Codes of courses that are not in this catalog. They are left out. */
	missing: string[];
}

/** Capital letters and digits only: QR codes hold those in 5.5 bits each, any other text in 8. */
function toBase32(bytes: Uint8Array) {
	let text = '';
	let rest = 0;
	let bits = 0;
	for (const byte of bytes) {
		rest = (rest << 8) | byte;
		for (bits += 8; bits >= 5; rest &= (1 << bits) - 1) {
			bits -= 5;
			text += (rest >> bits).toString(32);
		}
	}
	if (bits) text += (rest << (5 - bits)).toString(32);
	return text.toUpperCase();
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

/** Two characters that tell apart the few special topics which share a code in one term. */
function digest(title: string) {
	let hash = 0;
	for (const char of title) hash = (hash * 31 + char.codePointAt(0)!) % 1024;
	return hash.toString(32).padStart(2, '0');
}

function offeredIn(offerings: Offering[], code: string, term: string) {
	return offerings.filter((offering) => offering.code === code && offering.semesters.includes(term));
}

/** How to find a course in the catalog again, if what is found there is the same in every respect. */
function reference(course: Course, offerings: Offering[]) {
	if (!/^[A-Za-z]+\.\d{5}$/.test(course.code)) return;
	const records = offeredIn(offerings, course.code, course.semester);
	const topic = records.length > 1 ? digest(course.title) : '';
	const record = topic ? records.find(({ title }) => digest(title) === topic) : records[0];
	if (!record || (record.old ?? '') !== (course.old ?? '')) return;
	if ((['title', 'type', 'credit', 'au'] as const).some((key) => record[key] !== course[key])) return;
	return course.code.replace('.', '') + (topic && '-' + topic);
}

export async function encodePlan({ profile, courses }: Plan, offerings: Offering[]) {
	const { year, term, major, path, secondary, minorProgram, secondaryYear, secondaryTerm, international, talent } = profile;
	// Choices that are left over from another kind of program are nobody's business.
	const second = path === 'minor' || path === 'double';
	const program = second ? minorProgram ?? secondary : '';
	const curriculum = second && secondaryYear ? secondaryYear + '_' + secondaryTerm : '';
	const key = programKey(profile);
	const listed: Record<string, string> = {};
	const own: unknown[] = [];
	for (const course of courses) {
		const { code, semester, title, type, credit, au, old } = course;
		const preferred = !!key && course.preferredProgram === key;
		const found = reference(course, offerings);
		if (found) listed[semester] = (listed[semester] ?? '') + found + (preferred ? '*' : '');
		else own.push([code, semester, title, type, credit, au, old ?? '', +preferred]);
	}
	const text = JSON.stringify([[year, term, major, path, program, curriculum, +international, +talent], listed, own]);
	return VERSION + toBase32(await deflate(text));
}

/** The plan in a share hash, with or without the leading `#`. Null for anything that is not one. */
export async function decodePlan(hash: string, offerings: Offering[]): Promise<SharedPlan | null> {
	const payload = hash.replace(/^#/, '');
	if (payload[0] !== VERSION || payload.length > MAX_HASH) return null;
	try {
		const [profile, listed, own] = JSON.parse(await inflate(fromBase32(payload.slice(1))));
		const [year, term, major, path, program, curriculum, international, talent] = profile;
		const minor = Object.hasOwn(minorPrograms, program);
		const plan: Plan = {
			profile: {
				year, term, major: String(major) as Department, path,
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
		for (const [semester, codes] of Object.entries<string>(listed)) {
			if (!/^(?:[A-Za-z]+\d{5}(?:-[\da-v]{2})?\*?)+$/.test(codes)) return null;
			for (const [, prefix, number, topic, star] of codes.matchAll(/([A-Za-z]+)(\d{5})(?:-(..))?(\*?)/g)) {
				const code = prefix + '.' + number;
				const record = offeredIn(offerings, code, semester).find(({ title }) => !topic || digest(title) === topic);
				if (record) {
					const { semesters, ...course } = record;
					plan.courses.push({ ...course, semester, ...(star && { preferredProgram }) });
				} else missing.push(code);
			}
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
	return `${SITE_URL}/plan#${await encodePlan(plan, offerings)}`;
}
