import school from '#school';

/** Writes out a place, one line for each, as far as the catalog has a shorter form of it. */
export function fullPlace(where: string | null | undefined): string {
	return school.fullPlace(where ?? '');
}

/** The part of a place that fits on a timetable block. */
export function shortPlace(where: string | null | undefined): string {
	return fullPlace(where).split('\n').map(school.shortPlace).find(Boolean) ?? '';
}
