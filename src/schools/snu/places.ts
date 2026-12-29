import type { Place } from '../school.ts';

/** Reads "26-B101", "15-1-102" or, from a custom entry, "26동 B101호". Rooms on the other campuses begin with their names. */
export function building(line: string): Place | null {
	const match = /^\s*(\d{1,3}(?:-\d(?=[-동\s]))?)(?:동\s*|-|\s+(?=[A-Z]?\d))([A-Z]?-?\d[\dA-Z-]*)?/i.exec(line);
	return match && { code: match[1], room: match[2] ?? '' };
}

export const fullPlace = (where: string) => where.trim();

export const shortPlace = (line: string) => line.trim();
