import type { Place } from '../school.ts';

/** Buildings as the mathematics department's timetables name them, which are added to the catalog by hand. */
const NICKNAMES: Record<string, string> = { 창의: '(E11) 창의학습관', 자연: '(E6-1) 자연과학동', 산경: '(E2-1) 산업경영학동' };

/** Writes out a place like the rest of the catalog: "창의 311" is "(E11) 창의학습관 (311호)". */
export function fullPlace(where: string): string {
	return where.trim().replace(/^[ \t]*(창의|자연|산경)[ \t]*(\d{3,4}(?:-\d+)?)호?/gm, (_, name, room) => `${NICKNAMES[name]} (${room}호)`);
}

/** What a catalog puts before a place that has no code of its own: "(501) 본원캠퍼스기타(기타) …". */
const FILLER = /^(?:본원캠퍼스기타)?\s*(?:\(기타\)|기타(?=\s|$))?\s*/;
const ONLINE = /(?:비대면|원격)\s*(?:강의|수업)(?!실)|온라인|online/i;

/**
 * "(E11) 창의학습관 (401호)강의실" is "E11 401호". Without the code of a building on the main campus it is
 * all that the catalog says, as the code tells nobody where to go, or nothing if that is only "other".
 */
export function shortPlace(line: string): string {
	const text = line.trim();
	const building = /^\(\s*([^()]*?)\s*\)\s*/.exec(text);
	if (!building) return text;
	const rest = text.slice(building[0].length);
	if (/^[NEW]\d/.test(building[1])) {
		const room = /[A-Z]?\d{3,4}(-\d+)?호?/.exec(rest)?.[0];
		return [building[1], room].filter(Boolean).join(' ');
	}
	return ONLINE.exec(rest)?.[0] ?? rest.replace(FILLER, '').replaceAll('(기타)', '').replace(/\s+/g, ' ').trim();
}

/** Reads "(E3-1) 정보전자공학동 (1501호)강의실" from the catalog, or "E3-1 1501호" from a custom entry. */
export function building(line: string): Place | null {
	const match = /^\s*(?:\(\s*([A-Z]\d+(?:-\d+)?)\s*\)|([A-Z]\d+(?:-\d+)?)(?!\S))(.*)$/i.exec(line);
	if (!match) return null;
	// Some catalogs call the middle of E6 "E6-0".
	const code = (match[1] ?? match[2]).toUpperCase().replace(/-0$/, '');
	return { code, room: /[A-Z]?\d{3,4}(?:-\d+)?호?/.exec(match[3])?.[0] ?? '' };
}
