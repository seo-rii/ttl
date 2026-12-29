import { Codes, Words, chooseTerm, chooseWord } from './codes.ts';
import { chooseNumber, fromText, pack, powers, toText, unpack, type Choose } from './pack.ts';
import type { LectureIdentity } from './types.ts';
import type { School } from '../../schools/school.ts';

/** Where the site is. */
export const SITE = 'https://ttl.seorii.page';

/** A page of a university, for share links and QR codes. Those made on a preview of the site lead back to that. */
export const pageUrl = (school: string, page = '') => `${globalThis.location?.origin ?? SITE}/${school}${page}`;

/** Numbers of OTL's courses by code, as the crawler saves them in /otl.json. */
export type OtlNumbers = Record<string, number>;

/**
 * The page of OTL's dictionary for a lecture, with its reviews. OTL has some courses by their former code only.
 * Without the numbers yet, it is the dictionary itself.
 */
export function otlUrl({ code, old }: LectureIdentity, numbers: OtlNumbers | undefined): string | undefined {
	if (!code) return undefined;
	const dictionary = 'https://otl.sparcs.org/dictionary';
	if (!numbers) return dictionary;
	const id = numbers[code] ?? (old ? numbers[old] : undefined);
	return id === undefined ? undefined : `${dictionary}?courseId=${id}`;
}

/** This page in another semester, or in the same one without the shared timetable in its hash. */
export function semesterUrl(href: string, semester: string, byDefault: string) {
	const url = new URL(href);
	url.hash = '';
	if (semester === byDefault) url.searchParams.delete('semester');
	else url.searchParams.set('semester', semester);
	return url;
}

export interface SharedTable {
	semester: string;
	lectures: LectureIdentity[];
}

/** Links come from anyone. This is far more than any real timetable needs. */
const MAX_LECTURES = 2000;

const HAS_DEPARTMENT = powers('90');

/** What the hash of a link holds: the semester, then the code and section of each course, and seldom its department. */
function describe(choose: Choose, shared?: SharedTable): SharedTable {
	const semester = chooseTerm(choose, shared?.semester);
	const codes = new Codes(choose);
	const lectures: LectureIdentity[] = [];
	while (lectures.length < MAX_LECTURES) {
		const lecture = shared?.lectures[lectures.length];
		const code = codes.next(lecture?.code);
		if (!code) return { semester, lectures };
		const group = chooseWord(choose, lecture?.group);
		const named = choose(HAS_DEPARTMENT, lecture?.dept ? 1 : 0);
		lectures.push({ code, group, ...(named && { dept: chooseNumber(choose, lecture?.dept) }) });
	}
	throw new Error('Too long');
}

/** The same for the codes of other universities, which can have any form. */
function describeAny(choose: Choose, shared?: SharedTable): SharedTable {
	const semester = chooseTerm(choose, shared?.semester);
	const codes = new Words(choose), groups = new Words(choose);
	const lectures: LectureIdentity[] = [];
	while (lectures.length < MAX_LECTURES) {
		const lecture = shared?.lectures[lectures.length];
		const code = codes.next(lecture?.code);
		if (!code) return { semester, lectures };
		const group = groups.next(lecture?.group);
		const named = choose(HAS_DEPARTMENT, lecture?.dept ? 1 : 0);
		lectures.push({ code, group, ...(named && { dept: chooseNumber(choose, lecture?.dept) }) });
	}
	throw new Error('Too long');
}

/**
 * A link that opens these courses of a semester. It names their departments only where the semester's
 * `catalog` has another course with the same code and section. Custom entries have no place in the
 * catalog and are left out.
 */
export function shareUrl(lectures: LectureIdentity[], semester: string, catalog: LectureIdentity[], { id, kaistCodes }: Pick<School, 'id' | 'kaistCodes'>) {
	const courses = lectures.filter((lecture) => !lecture.custom && lecture.code).map(({ code = '', group, dept }) => ({ code, group, dept }));
	// The few codes of another form, such as 19.495, only fit the oldest links.
	if (kaistCodes && !courses.every(({ code, group }) => /^[A-Za-z]+\.\d{5}$/.test(code) && /^[A-Za-z\d]*$/.test(group ?? ''))) {
		return `${pageUrl(id)}?semester=${semester}#${btoa(JSON.stringify(courses))}`;
	}
	const items = courses.map(({ code, group, dept }) => {
		const ambiguous = catalog.some((other) => other.code === code && other.group === group && other.dept !== dept);
		return { code, group: group ?? '', ...(ambiguous && { dept }) };
	});
	// A dot in front keeps the two forms apart.
	const [mark, form] = kaistCodes ? ['', describe] : ['.', describeAny];
	return `${pageUrl(id)}#${mark}${toText(pack((choose) => form(choose, { semester, lectures: items })))}`;
}

/**
 * Decodes a share hash (with or without the leading `#`), also of the older links: `263-CS20004A-CS20006`,
 * and before that JSON in base64, which has its semester in `?semester=`. Returns null for anything that
 * is not a valid share payload instead of throwing.
 */
export function decodeShare(hash: string | null | undefined, semester?: string | null): SharedTable | null {
	const payload = (hash || '').replace(/^#/, '');
	const [term, ...items] = payload.split('-');
	if (/^\d\d[1-4]$/.test(term)) {
		const lectures: LectureIdentity[] = [];
		for (const item of items) {
			const match = /^([A-Za-z]+)(\d{5})([A-Za-z\d]*)(?:\.(\d+))?$/.exec(item);
			if (!match) return null;
			const [, prefix, number, group, dept] = match;
			lectures.push({ code: `${prefix}.${number}`, group, ...(dept && { dept: Number(dept) }) });
		}
		return { semester: `20${term.slice(0, 2)}_${term[2]}`, lectures };
	}
	try {
		const any = payload.startsWith('.');
		const packed = fromText(any ? payload.slice(1) : payload);
		if (packed !== undefined) return unpack(packed, any ? describeAny : describe);
		const decoded: unknown = JSON.parse(atob(payload));
		if (!Array.isArray(decoded) || !decoded.length) return null;
		// Only catalog references may cross the share boundary. Custom entries are local.
		if (!decoded.every((item) => item && !item.custom && typeof item.code === 'string' && item.code)) return null;
		// The first links named no semester. They were all made in the fall of 2026.
		return { semester: semester ?? '2026_3', lectures: decoded };
	} catch {
		return null;
	}
}

/** The file name of an image made at this local time, so that no two images get the same one. */
export function imageName(date: Date) {
	const join = (separator: string, ...parts: number[]) => parts.map((part) => String(part).padStart(2, '0')).join(separator);
	const day = join('-', date.getFullYear(), date.getMonth() + 1, date.getDate());
	return `TTL_${day}_${join('-', date.getHours(), date.getMinutes(), date.getSeconds())}.png`;
}
