import type { Place } from '../school.ts';
import survey from './campus.json' with { type: 'json' };

// The grid uses initials for halls and full names for athletics facilities.
// Building names and coordinates: https://www.cnue.ac.kr/cnue/intro/campus-map.do
const halls = new Map(survey.buildings.map((hall) => [hall.code, hall]));
const venues: Record<string, Place> = {
	체육관: { code: '체', room: '' },
	무용실: { code: '무', room: '무용실' },
	운동장: { code: '운동장', room: '' },
	골프장: { code: '골프장', room: '' },
	테니스장: { code: '테니스장', room: '' }
};

export const shortPlace = (line: string) => line.trim().replace(/\s+\(.+\)$/, '').replace(/\s+/g, '');

export function building(line: string): Place | null {
	const key = shortPlace(line);
	if (Object.hasOwn(venues, key)) return venues[key];
	const match = /^([강과홍석미체전음실집])(\d{3})?$/.exec(key);
	return match ? { code: match[1], room: match[2] ?? '' } : null;
}

export function namedPlace(line: string, locale: 'ko' | 'en') {
	const key = shortPlace(line);
	const place = building(key);
	const name = place && halls.get(place.code)?.[locale];
	return name && name !== key ? key + ' (' + name + ')' : key;
}

export function fullPlace(where: string) {
	return where.split('\n').map((line) => line.endsWith(')') ? line : namedPlace(line, 'ko')).join('\n');
}
