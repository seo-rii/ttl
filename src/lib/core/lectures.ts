import { toMinutes } from './time.ts';
import type { Lecture, LectureIdentity, TimeSlot } from './types.ts';

/**
 * A stable identity for a course section. Custom timetable entries and records without a
 * course code have no catalog identity, so the object itself is their key.
 */
export function lectureKey(lecture: LectureIdentity | null | undefined): string | object | null | undefined {
	if (!lecture || lecture.custom || !lecture.code) return lecture;
	return JSON.stringify([lecture.code, lecture.group, lecture.dept]);
}

export function sameLecture(a: LectureIdentity | null | undefined, b: LectureIdentity | null | undefined) {
	return lectureKey(a) === lectureKey(b);
}

/** Drops later copies of the same course, keeping the first record. */
export function uniqueLectures<T extends LectureIdentity>(lectures: T[]): T[] {
	const seen = new Set<unknown>();
	return lectures.filter((lecture) => {
		const key = lectureKey(lecture);
		if (seen.has(key)) return false;
		seen.add(key);
		return true;
	});
}

/** Special topics share a code but not their titles: they are different courses, not sections of one. */
function sameCourse(a: Lecture, b: Lecture) {
	return !a.custom && !b.custom && !!a.code && a.code === b.code && a.title === b.title;
}

/**
 * The courses that are in both timetables. Each lecture, by `lectureKey()`, leads to its counterpart in the other
 * timetable: the same section if it is there, or else another one of the same course.
 */
export function commonCourses(mine: Lecture[], theirs: Lecture[]): Map<unknown, Lecture> {
	const common = new Map<unknown, Lecture>();
	for (const [lectures, others] of [[mine, theirs], [theirs, mine]]) {
		for (const lecture of lectures) {
			const sections = others.filter((other) => sameCourse(lecture, other));
			if (sections.length) common.set(lectureKey(lecture), sections.find((other) => sameLecture(lecture, other)) ?? sections[0]);
		}
	}
	return common;
}

/** Adds the course, or removes every copy of it if it is already present. Never mutates. */
export function toggleLecture<T extends LectureIdentity>(lectures: T[], lecture: T): T[] {
	return lectures.some((item) => sameLecture(item, lecture))
		? lectures.filter((item) => !sameLecture(item, lecture))
		: [...lectures, lecture];
}

/** Without what the catalogs say in place of a name while there is none. */
export function namedProfessors(prof: string[] = []) {
	return prof.filter((name) => name && !/^(담당교수미정|staff( 이름작성)?)$/i.test(name));
}

/**
 * Whether this is a section from the mathematics department's own list (static/ko/add_*.json), which
 * is used until KAIST's ERP has them. They meet at some time, but nothing is known of their seats.
 */
export function isAddedByHand({ dept, time, cap, reg }: Lecture) {
	return dept === 833 && time.length > 0 && !cap && !reg;
}

function matchLecture<T extends LectureIdentity>(entry: LectureIdentity, catalog: T[]) {
	return catalog.find(
		(lecture) =>
			(lecture.code === entry.code || lecture.old === entry.code) &&
			lecture.group === entry.group &&
			// Older shared links contain only the course code and section.
			(entry.dept == null || lecture.dept === entry.dept)
	);
}

/** Maps saved or shared selections onto fresh catalog records; custom entries are kept as-is. */
export function resolveLectures<T extends LectureIdentity>(saved: LectureIdentity[], catalog: T[]): T[] {
	const resolved = saved.map((entry) => entry.custom ? (entry as T) : matchLecture(entry, catalog));
	return uniqueLectures(resolved.filter((lecture): lecture is T => lecture !== undefined));
}

export function validSlot(slot: TimeSlot) {
	if (!slot) return false;
	const { date, sh, sm, eh, em } = slot;
	return [date, sh, sm, eh, em].every(Number.isInteger)
		&& date >= 0 && date <= 6 && sh >= 0 && (eh < 24 || (eh === 24 && em === 0))
		&& sm >= 0 && sm < 60 && em >= 0 && em < 60
		&& toMinutes(sh, sm) < toMinutes(eh, em);
}

/** Unavailable sections may still exist in the other language's catalog. */
export function restoreLectures(saved: unknown[], catalog: Lecture[]) {
	const visible: Lecture[] = [];
	const hidden: LectureIdentity[] = [];
	for (const record of saved) {
		if (!record || typeof record !== 'object') continue;
		const entry = record as Partial<Lecture>;
		if (entry.custom) {
			const { title, where, time } = entry;
			if (entry.custom !== true || typeof title !== 'string' || (where != null && typeof where !== 'string')) continue;
			if (!Array.isArray(time) || !time.length || !time.every(validSlot)) continue;
			visible.push({ custom: true, title, where, time, credit: 0 });
		} else if (typeof entry.code === 'string' && entry.code && (entry.group == null || typeof entry.group === 'string')
			&& (entry.dept == null || Number.isInteger(entry.dept))) {
			const lecture = matchLecture(entry, catalog);
			if (lecture) visible.push(lecture);
			else hidden.push(entry);
		}
	}
	return { visible: uniqueLectures(visible), hidden: uniqueLectures(hidden) };
}
