import type { Locale } from '../../lib/core/preferences.ts';
import type { Place } from '../school.ts';

/** The university's campus directory and mechatronics room lists.
 * https://www.koreatech.ac.kr/menu.es?mid=a10107010000 */
export const BUILDINGS: Record<string, [string, string]> = {
	'1공': ['공학1관', 'Engineering 1'],
	'2공': ['공학2관', 'Engineering 2'],
	'3공': ['공학3관', 'Engineering 3'],
	'4공': ['공학4관', 'Engineering 4'],
	인경: ['인문경영관', 'Liberal Arts and Business'],
	담헌: ['담헌실학관', 'Damheon Hall'],
	미래: ['다담미래학습관', 'Dadam Future Learning Center'],
	새롬: ['새롬관', 'Saerom Hall'],
	다산: ['다산정보관', 'Dasan Library'],
	국제: ['국제교육센터', 'Global Education Center'],
	본부: ['대학본부', 'Administration'],
	학생: ['학생회관', 'Student Union'],
	복지: ['복지관', 'Welfare Center'],
	강당: ['강당', 'Auditorium'],
	체육: ['체육관', 'Gymnasium'],
	나래: ['KOREATECH R&D 돔', 'R&D Dome']
};
const names = Object.entries(BUILDINGS).flatMap(([code, labels]) =>
	[code, ...labels].map((name) => ({ name, code }))
).sort((a, b) => b.name.length - a.name.length);

export function building(line: string): Place | null {
	const label = line.trim().replace(/^공학\s*(\d)관/, '공학$1관').replace(/^인경관/, '인경').replace(/(\d)호$/, '$1');
	const found = names.find(({ name }) => label.startsWith(name));
	if (!found) return null;
	const room = label.slice(found.name.length).trim();
	if (room && !/^[A-Z]?\d+[-A-Z\d]*$/.test(room)) return null;
	return { code: found.code, room };
}

/** Bare room numbers have this meaning only in the department's own workbook. */
export function mechatronicsRoom(text: string) {
	const value = text.trim();
	const label = /^[BCE]\d{3}$/.test(value) ? '1공' + value : /^3\d{3}$/.test(value) ? '3공' + value : value;
	const place = building(label);
	if (!place) throw new Error('Unknown mechatronics room ' + value);
	return place.code + place.room;
}

export const buildingName = (code: string, locale: Locale) => BUILDINGS[code]?.[locale === 'ko' ? 0 : 1] ?? code;
export function englishPlace(where: string) {
	const place = building(where);
	return place ? [buildingName(place.code, 'en'), place.room].filter(Boolean).join(' ') : where;
}

export function fullPlace(where: string) {
	return where.split('\n').map((line) => {
		const place = building(line);
		if (!place || /^[A-Za-z]/.test(line)) return line;
		return [buildingName(place.code, 'ko'), place.room].filter(Boolean).join(' ');
	}).join('\n');
}

export function shortPlace(line: string) {
	const place = building(line);
	return !place || /^[A-Za-z]/.test(line) ? line : place.code + place.room;
}
