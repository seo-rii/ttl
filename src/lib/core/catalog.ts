import { sort } from 'fast-sort';
import { uniqueLectures } from './lectures.ts';
import { competitionRatio } from './compete.ts';
import { conflictsWith } from './time.ts';
import type { Lecture } from './types.ts';

/** Course titles that are never offered for timetable planning. */
export const IGNORED_TITLES = ['개별연구', 'Thesis Study(Undergraduate)'];

/** Course type filters, by locale. */
export const COURSE_TYPES = {
	ko: ['기초필수', '기초선택', '전공필수', '전공선택', '교양필수', '인문사회선택', '공통필수', '자유선택'],
	en: [
		'Basic Required',
		'Basic Elective',
		'Major Required',
		'Major Elective',
		'Mandatory General Courses',
		'Humanities & Social Elective',
		'General Required',
		'Other Elective'
	]
};

/** Sort modes cycled by the sort button: by code or competition, ascending or descending. */
export const SORT_MODES = [
	{ by: 'code', descending: false },
	{ by: 'code', descending: true },
	{ by: 'competition', descending: false },
	{ by: 'competition', descending: true }
] as const;

export interface LectureFilters {
	query?: string;
	dept?: string | number | null;
	type?: string | null;
	/** Leave out the courses that meet at the same time as one of these. */
	around?: Lecture[];
	/** Leave out the courses without a class time. */
	timed?: boolean;
	deptMap?: Record<string, string>;
	sortMode?: number;
}

export function visibleLectures<T extends { title: string }>(lectures: T[]): T[] {
	return lectures.filter((lecture) => !IGNORED_TITLES.some((title) => lecture.title.includes(title)));
}

/**
 * Title, professor and department match when every character of the query appears in them;
 * course codes match on a plain substring.
 */
export function matchesSearch(lecture: Lecture, query: string, deptMap: Record<string, string>) {
	const needle = (query || '').toLowerCase();
	if (!needle) return true;
	const names = [lecture.title, ...(lecture.prof || []), deptMap[String(lecture.dept)]];
	const codes = [lecture.code, lecture.old];
	return (
		names.some((name) => {
			const haystack = (name || '').toLowerCase();
			return needle.split('').every((char) => haystack.includes(char));
		}) || codes.some((code) => (code || '').toLowerCase().includes(needle))
	);
}

export function filterLectures<T extends Lecture>(
	lectures: T[],
	{ query = '', dept = null, type = null, around = [], timed = false, deptMap = {}, sortMode = 0 }: LectureFilters
): T[] {
	const matched = uniqueLectures(lectures).filter(
		(lecture) =>
			matchesSearch(lecture, query, deptMap) &&
			(!dept || lecture.dept === +dept) &&
			(!type || (lecture.type || '').startsWith(type)) &&
			(!timed || lecture.time.length > 0) &&
			!conflictsWith(lecture, around).length
	);
	const mode = SORT_MODES[sortMode % SORT_MODES.length];
	const key = (lecture: T) => (mode.by === 'code' ? lecture.code : competitionRatio(lecture));
	return mode.descending ? sort(matched).desc(key) : sort(matched).asc(key);
}

/** Department ids ordered by their display name. */
export function sortedDepartments(deptMap: Record<string, string>) {
	return sort(Object.keys(deptMap)).asc((id) => deptMap[id]);
}
