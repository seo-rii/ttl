import type { LectureIdentity } from './types.ts';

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

/** Adds the course, or removes every copy of it if it is already present. Never mutates. */
export function toggleLecture<T extends LectureIdentity>(lectures: T[], lecture: T): T[] {
	return lectures.some((item) => sameLecture(item, lecture))
		? lectures.filter((item) => !sameLecture(item, lecture))
		: [...lectures, lecture];
}

/** Maps saved or shared selections onto fresh catalog records; custom entries are kept as-is. */
export function resolveLectures<T extends LectureIdentity>(saved: LectureIdentity[], catalog: T[]): T[] {
	const resolved = saved.map((entry) =>
		entry.custom
			? (entry as T)
			: catalog.find(
					(lecture) =>
						(lecture.code === entry.code || lecture.old === entry.code) &&
						lecture.group === entry.group &&
						// Older shared links contain only the course code and section.
						(entry.dept == null || lecture.dept === entry.dept)
				)
	);
	return uniqueLectures(resolved.filter((lecture): lecture is T => lecture !== undefined));
}
