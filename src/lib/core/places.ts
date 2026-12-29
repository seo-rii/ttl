import type { School } from '../../schools/school.ts';

/** Writes out a place, one line for each, as far as the catalog has a shorter form of it. */
export function fullPlace(where: string | null | undefined, school: Pick<School, 'fullPlace'>): string {
	return school.fullPlace(where ?? '');
}

/** The part of a place that fits on a timetable block. */
export function shortPlace(where: string | null | undefined, school: Pick<School, 'fullPlace' | 'shortPlace'>): string {
	return fullPlace(where, school).split('\n').map(school.shortPlace).find(Boolean) ?? '';
}
