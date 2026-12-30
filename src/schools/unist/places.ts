import type { Locale } from '../../lib/core/preferences.ts';
import type { Place } from '../school.ts';
import campus from './campus.json' with { type: 'json' };

/** UNIST's campus map and its timetable both use three-digit building numbers. */
const names = new Map(campus.buildings.map(({ code, ko, en }) => [code, { ko: ko ?? code, en }]));
const byName = [...names].flatMap(([code, { ko, en }]) => [ko, en].map((name) => ({ name, code })))
	.sort((a, b) => b.name.length - a.name.length);

/** Retain the wing, subdivision and secondary room label of "110-N106-1" or "108-318(G)". */
const ROOM = /^([A-Z]?\d+(?:-[A-Z0-9]+)?(?:\([A-Z]\))?)호?$/i;

export function building(line: string): Place | null {
	const text = line.trim().replace(/^\(F\)\s*/, '').replace(/\s+\([^()]+\)$/, '');
	const numbered = /^(\d{3})(?:동)?(?:[-\s]+(.+))?$/.exec(text);
	const named = byName.find(({ name }) => text === name || text.startsWith(name + ' '));
	const code = numbered?.[1] ?? named?.code;
	if (!code || !names.has(code)) return null;
	const rest = numbered?.[2] ?? (named ? text.slice(named.name.length).trim() : '');
	if (!rest) return { code, room: '' };
	const room = ROOM.exec(rest)?.[1];
	return room ? { code, room } : null;
}

export const buildingName = (code: string, locale: Locale) => {
	if (/^\d{3}$/.test(code)) return locale === 'ko' ? code + '동' : code;
	return names.get(code)?.[locale] ?? code;
};

export function namedPlace(room: string, locale: Locale): string {
	const place = building(room);
	if (!place) return room;
	const name = names.get(place.code)![locale];
	return name === room ? name : `${room} (${name})`;
}

export const fullPlace = (where: string) => where.split('\n')
	.map((line) => /^\d{3}-\S+$/.test(line) ? namedPlace(line, 'ko') : line).join('\n');

export const shortPlace = (line: string) => line.trim().replace(/\s+\([^()]+\)$/, '');
