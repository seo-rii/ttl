import type { Place } from '../school.ts';
import survey from './campus.json' with { type: 'json' };

// Room keys in each grade's 시간표, locations on https://www.cje.ac.kr/web/content.do?menu_cd=000057
const halls = new Map(survey.buildings.map((hall) => [hall.code, hall]));
const facilities: Record<string, Place> = {
	피트니스센터: { code: '수', room: '202' },
	탁구장: { code: '수', room: '202' },
	수영장: { code: '수', room: '102' }
};

export function shortPlace(line: string) {
	return line.trim().replace(/\s+\(.+\)$/, '');
}

export function building(line: string): Place | null {
	const name = shortPlace(line);
	if (Object.hasOwn(facilities, name)) return facilities[name];
	const room = /^([가-힣])(\d{3})$/.exec(name);
	if (room && halls.has(room[1])) return { code: room[1], room: room[2] === '000' ? '' : room[2] };
	const hall = survey.buildings.find(({ ko, en }) => name === ko || name === en);
	return hall ? { code: hall.code, room: '' } : null;
}

export function namedPlace(line: string, locale: 'ko' | 'en') {
	const key = shortPlace(line);
	const location = building(key);
	const name = location && halls.get(location.code)?.[locale];
	return name && name !== key ? key + ' (' + name + ')' : key;
}

export function fullPlace(where: string) {
	return where.split('\n').map((line) => line.endsWith(')') ? line : namedPlace(line, 'ko')).join('\n');
}
