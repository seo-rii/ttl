import { sort } from 'fast-sort';
import { uniqueLectures } from './lectures.ts';
import { competitionRatio } from './compete.ts';
import { conflictsWith } from './time.ts';
import type { Lecture } from './types.ts';
import type { School } from '../../schools/school.ts';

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

/** Without the courses that are never offered for timetable planning. */
export function visibleLectures<T extends { title: string }>(lectures: T[], { ignoredTitles }: Pick<School, 'ignoredTitles'>): T[] {
	return lectures.filter((lecture) => !ignoredTitles.some((title) => lecture.title.includes(title)));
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

/** Whether the title, a professor, the department or the code has the query in it, whatever the spaces. */
function hasText(lecture: Lecture, query: string, deptMap: Record<string, string>) {
	const plain = (text: string) => text.toLowerCase().replace(/\s/g, '');
	const needle = plain(query);
	return [lecture.title, lecture.code, deptMap[String(lecture.dept)], ...(lecture.prof || [])].some((text) => plain(text || '').includes(needle));
}

export function filterLectures<T extends Lecture>(
	lectures: T[],
	{ query = '', dept = null, type = null, around = [], timed = false, deptMap = {}, sortMode = 0 }: LectureFilters,
	{ exactFirst, isType = (own, chosen) => own.startsWith(chosen) }: Pick<School, 'exactFirst' | 'isType'>
): T[] {
	const matched = uniqueLectures(lectures).filter(
		(lecture) =>
			matchesSearch(lecture, query, deptMap) &&
			(!dept || lecture.dept === +dept) &&
			(!type || isType(lecture.type || '', type)) &&
			(!timed || lecture.time.length > 0) &&
			!conflictsWith(lecture, around).length
	);
	const mode = SORT_MODES[sortMode % SORT_MODES.length];
	const key = (lecture: T) => (mode.by === 'code' ? lecture.code : competitionRatio(lecture));
	const sorted = mode.descending ? sort(matched).desc(key) : sort(matched).asc(key);
	if (!exactFirst || !query) return sorted;
	const exact = new Set(sorted.filter((lecture) => hasText(lecture, query, deptMap)));
	return [...exact, ...sorted.filter((lecture) => !exact.has(lecture))];
}

/** Department ids ordered by their display name. */
export function sortedDepartments(deptMap: Record<string, string>) {
	return sort(Object.keys(deptMap)).asc((id) => deptMap[id]);
}
