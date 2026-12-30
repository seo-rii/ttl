import type { Place } from '../school.ts';
import survey from './campus.json' with { type: 'json' };

// Numbering and gym aliases: https://www.bnue.ac.kr/board/detail/community01_02/44397
// Main Building 2F, map pins and floor plans: https://www.bnue.ac.kr/content/intro07_03
const halls = new Map(survey.buildings.map((hall) => [hall.code, hall]));
const rooms: Record<string, Place> = {
	체조실: { code: '14', room: '체조실' },
	무용실: { code: '14', room: '무용실' },
	한새공작소: { code: '11', room: '한새공작소' },
	농업실습실: { code: '6', room: '농업실습실' }
};

export function shortPlace(line: string) {
	return line.trim().replace(/\s+\(.+\)$/, '').replace(/^1제육관$/, '제1체육관').replace(/^([12])체육관$/, '제$1체육관');
}

export function building(line: string): Place | null {
	const name = shortPlace(line);
	if (Object.hasOwn(rooms, name)) return rooms[name];
	const number = /^([1-9]\d?)(\d{3})$/.exec(name);
	if (number && halls.has(number[1])) return { code: number[1], room: number[2] };
	const hall = survey.buildings.find(({ ko, en }) => ko === name || en === name);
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
