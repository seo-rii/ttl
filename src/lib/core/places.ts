/** What a catalog puts before a place that has no code of its own: "(501) 본원캠퍼스기타(기타) …". */
const FILLER = /^(?:본원캠퍼스기타)?\s*(?:\(기타\)|기타(?=\s|$))?\s*/;
const ONLINE = /(?:비대면|원격)\s*(?:강의|수업)(?!실)|온라인|online/i;

function shortLine(line: string): string {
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

/**
 * The part of a place that fits on a timetable block: "(E11) 창의학습관 (401호)강의실" is "E11 401호".
 * Without the code of a building on the main campus it is all that the catalog says, as the code
 * tells nobody where to go, or nothing if that is only "other".
 */
export function shortPlace(where: string | null | undefined): string {
	return (where ?? '').split('\n').map(shortLine).find(Boolean) ?? '';
}
