/**
 * The part of a room that fits on a timetable block: "(E11) 창의학습관 (401호)강의실" is "E11 401호".
 * Places in any other form are returned as they are, without a leading building number.
 */
export function shortPlace(where: string | null | undefined): string {
	const text = (where ?? '').trim();
	const building = /^\(\s*([^()]*?)\s*\)\s*/.exec(text);
	if (!building) return text;
	const rest = text.slice(building[0].length);
	const online = /비대면\s*강의|Online/.exec(rest)?.[0];
	if (online) return online;
	const code = /^[A-Z]/.test(building[1]) ? building[1] : '';
	const room = /[A-Z]?\d{3,4}(-\d+)?호?/.exec(rest)?.[0];
	return [code, room].filter(Boolean).join(' ') || rest;
}
