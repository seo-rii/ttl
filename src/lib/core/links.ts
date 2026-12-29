import otlId from './otlMap.ts';
import semesters from './semesters.json' with { type: 'json' };
import type { LectureIdentity } from './types.ts';

/** Public origin used for share links and QR codes. */
export const SITE_URL = 'https://ttl.seorii.page';

export function syllabusUrl({
	year,
	term,
	kcode,
	dept,
	group
}: {
	year: number;
	term: number;
	kcode?: string | null;
	dept?: number;
	group?: string;
}) {
	const query = new URLSearchParams({
		year: String(year),
		term: String(term),
		subject_no: String(kcode ?? ''),
		dept_id: String(dept ?? ''),
		lecture_class: String(group ?? '')
	});
	return `https://cais.kaist.ac.kr/syllabusInfo?${query}`;
}

/**
 * OTL dictionary link for a lecture. The OTL table is keyed by legacy course codes, so the
 * legacy code is tried before the current one.
 */
export function otlUrl(lecture: LectureIdentity): string | undefined {
	const id = otlId(lecture.old) ?? otlId(lecture.code);
	return id === undefined ? undefined : `https://otl.sparcs.org/dictionary?startCourseId=${id}`;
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

/**
 * A link that opens these courses of a semester, e.g. `/#263-CS20004A-HSS10007`: the year and term,
 * then the code and section of each course. Its department follows, as in `BIZ91200.8561`, only if
 * the semester's `catalog` has another course with the same code and section. Custom entries have no
 * place in the catalog and are left out.
 */
export function shareUrl(lectures: LectureIdentity[], semester: string, catalog: LectureIdentity[]) {
	const courses = lectures.filter((lecture) => !lecture.custom && lecture.code).map(({ code = '', group, dept }) => ({ code, group, dept }));
	// The few codes of another form, such as 19.495, only fit the older and longer links.
	if (!courses.every(({ code, group }) => /^[A-Za-z]+\.\d{5}$/.test(code) && /^[A-Za-z\d]*$/.test(group ?? ''))) {
		return `${SITE_URL}/?semester=${semester}#${btoa(JSON.stringify(courses))}`;
	}
	const items = courses.map(({ code, group, dept }) => {
		const ambiguous = catalog.some((other) => other.code === code && other.group === group && other.dept !== dept);
		return code.replace('.', '') + (group ?? '') + (ambiguous ? `.${dept}` : '');
	});
	return `${SITE_URL}/#${[semester.slice(2).replace('_', ''), ...items].join('-')}`;
}

/**
 * Decodes a share hash (with or without the leading `#`), also of the older links, which hold JSON
 * in base64 and have their semester in `?semester=`. Returns null for anything that is not a valid
 * share payload instead of throwing.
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
