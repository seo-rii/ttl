import { Codes, chooseTerm, chooseWord } from './codes.ts';
import { namedProfessors } from './lectures.ts';
import { chooseNumber, fromText, pack, powers, toText, unpack, type Choose } from './pack.ts';
import semesters from './semesters.json' with { type: 'json' };
import type { Locale } from './preferences.ts';
import type { Lecture, LectureIdentity } from './types.ts';

/** Public origin used for share links and QR codes. */
export const SITE_URL = 'https://ttl.seorii.page';

/**
 * The page of KAIST's ERP for a section's syllabus. It takes the text to search for and can open the
 * syllabus of the first result, but it cannot be asked for a section: "B" is ignored. So it opens the
 * syllabus only if the course and, among several `sections` of it in that term, a part of the
 * professor's name lead to one result. Otherwise it lists what it found.
 *
 * The names are those of the page's language, and `locale` sets that.
 */
export function syllabusUrl(
	{ code, prof }: Pick<Lecture, 'code' | 'prof'>,
	sections: Pick<Lecture, 'prof'>[],
	{ year, term, locale }: { year: number; term: number; locale: Locale }
) {
	let found = sections;
	let chrgNm: string | undefined;
	// English names are saved in two parts, "Kim" and "Jung-in". Either is enough if nobody else has it.
	for (const name of namedProfessors(prof)) {
		const matching = sections.filter((section) => section.prof?.some((other) => other.toLowerCase().includes(name.toLowerCase())));
		if (matching.length < found.length) [found, chrgNm] = [matching, name];
	}
	const search = { syy: String(year), smtDivCd: String(term), subjtCd: code, chrgNm, syllabusOpenYn: found.length === 1 ? '1' : '0' };
	// btoa() only takes Latin letters. JSON can have the others as \uXXXX.
	const json = JSON.stringify(search).replace(/[^\0-\x7f]/g, (letter) => `\\u${letter.charCodeAt(0).toString(16).padStart(4, '0')}`);
	return `https://erp.kaist.ac.kr/com/lgin/SsoCtr/initExtPageWork.do?${new URLSearchParams({ link: 'estblSubjt', locale, params: btoa(json) })}`;
}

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
export function semesterUrl(href: string, semester: string) {
	const url = new URL(href);
	url.hash = '';
	if (semester === semesters.default) url.searchParams.delete('semester');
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

/**
 * A link that opens these courses of a semester. It names their departments only where the semester's
 * `catalog` has another course with the same code and section. Custom entries have no place in the
 * catalog and are left out.
 */
export function shareUrl(lectures: LectureIdentity[], semester: string, catalog: LectureIdentity[]) {
	const courses = lectures.filter((lecture) => !lecture.custom && lecture.code).map(({ code = '', group, dept }) => ({ code, group, dept }));
	// The few codes of another form, such as 19.495, only fit the oldest links.
	if (!courses.every(({ code, group }) => /^[A-Za-z]+\.\d{5}$/.test(code) && /^[A-Za-z\d]*$/.test(group ?? ''))) {
		return `${SITE_URL}/?semester=${semester}#${btoa(JSON.stringify(courses))}`;
	}
	const items = courses.map(({ code, group, dept }) => {
		const ambiguous = catalog.some((other) => other.code === code && other.group === group && other.dept !== dept);
		return { code, group: group ?? '', ...(ambiguous && { dept }) };
	});
	return `${SITE_URL}/#${toText(pack((choose) => describe(choose, { semester, lectures: items })))}`;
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
		const packed = fromText(payload);
		if (packed !== undefined) return unpack(packed, describe);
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
