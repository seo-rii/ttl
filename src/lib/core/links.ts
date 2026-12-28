import otlId from './otlMap.ts';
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

/** Encodes the catalog identity of the selected lectures. Custom entries have none and are left out. */
export function encodeShare(lectures: LectureIdentity[]) {
	return btoa(
		JSON.stringify(lectures.filter((lecture) => !lecture.custom && lecture.code).map(({ code, group, dept }) => ({ code, group, dept })))
	);
}

/**
 * Decodes a share hash (with or without the leading `#`). Returns null for anything that is
 * not a valid share payload instead of throwing.
 */
export function decodeShare(hash: string | null | undefined): LectureIdentity[] | null {
	const payload = (hash || '').replace(/^#/, '');
	if (!payload) return null;
	try {
		const decoded: unknown = JSON.parse(atob(payload));
		if (!Array.isArray(decoded) || !decoded.length) return null;
		// Only catalog references may cross the share boundary. Custom entries are local.
		if (!decoded.every((item) => item && !item.custom && typeof item.code === 'string' && item.code)) return null;
		return decoded;
	} catch {
		return null;
	}
}

export function shareUrl(lectures: LectureIdentity[], semester: string) {
	return `${SITE_URL}/?semester=${encodeURIComponent(semester)}#${encodeShare(lectures)}`;
}

/** The file name of an image made at this local time, so that no two images get the same one. */
export function imageName(date: Date) {
	const join = (separator: string, ...parts: number[]) => parts.map((part) => String(part).padStart(2, '0')).join(separator);
	const day = join('-', date.getFullYear(), date.getMonth() + 1, date.getDate());
	return `TTL_${day}_${join('-', date.getHours(), date.getMinutes(), date.getSeconds())}.png`;
}
