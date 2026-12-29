import type { Locale } from '../../lib/core/preferences.ts';
import type { Place } from '../school.ts';

interface Named {
	/** As the university's campus map has it. */
	ko: string;
	/** Not of all, as the campus map is only in Korean. These are from OpenStreetMap, and the library's own. */
	en?: string;
	/** `ko` and `en` as labels, for the buildings without a code of the university's. */
	short?: readonly [ko: string, en: string];
}

/** The buildings on the campus map by the university's codes, which are before the number of a room, and three without one. */
export const BUILDINGS: Record<string, Named> = {
	A: { ko: '본관', en: 'Administration Hall' },
	GN: { ko: '게페르트 남덕우 경제관', en: 'Geppert-Nam Duck Woo Hall' },
	GA: { ko: '삼성 가브리엘관', en: 'Samsung Gabriel Hall' },
	PA: { ko: '금호아시아나 바오로 경영관' },
	T: { ko: '토마스 모어관', en: 'Thomas More Hall' },
	MA: { ko: '마태오관', en: 'Matthew Hall' },
	M: { ko: '메리홀', en: 'Mary Hall' },
	I: { ko: '성이냐시오관', en: 'St. Ignatius Hall' },
	E: { ko: '엠마오관', en: 'Emmaus Hall' },
	CY: { ko: '최양업관', en: 'Choe Yangeop Hall' },
	X: { ko: '하비에르관', en: 'Xavier Hall' },
	D: { ko: '다산관', en: 'Dasan Hall' },
	GH: { ko: '곤자가 국제학사', en: 'Gonzaga Hall' },
	GP: { ko: '곤자가 플라자', en: 'Gonzaga Plaza' },
	TE: { ko: '떼이야르관', en: 'Teilhard Hall' },
	J: { ko: '정하상관', en: 'Jeong Hasang Hall' },
	F: { ko: '포스코 프란치스코관', en: 'POSCO Francisco Hall' },
	RA: { ko: '리치별관', en: 'Ricci Annex Hall' },
	AS: { ko: '아담샬관', en: 'Adam Schall Hall' },
	R: { ko: '리치과학관', en: 'Ricci Hall' },
	K: { ko: '김대건관', en: 'Kim Daegon Hall' },
	AR: { ko: '아루페관', en: 'Arrupe Hall' },
	BW: { ko: '베르크만스 우정원', en: 'Berchmans Woojung Hall' },
	도서관: { ko: '로욜라 도서관', en: 'Loyola Library', short: ['도서관', 'Library'] },
	체육관: { ko: '체육관', en: 'Gymnasium', short: ['체육관', 'Gymnasium'] },
	예수회공동체: { ko: '예수회공동체', en: 'Jesuit Community', short: ['예수회공동체', 'Jesuit Community'] }
};

/** Codes before a room that the campus map does not have, and what they are there: the basement of 다산관. */
const PARTS: Record<string, [code: string, floor: string]> = { DB: ['D', 'B'] };

/** Every way to write a building without its code, longest first. */
const NAMES = Object.entries(BUILDINGS)
	.flatMap(([code, { ko, en, short }]) => [ko, en, ...(short ?? [])].flatMap((name) => (name ? [{ code, name }] : [])))
	.sort((a, b) => b.name.length - a.name.length);

const ROOM = /^(?:([A-Z]{1,2})관?)?[\s-]?(\d{2,4}[A-Z]?)호?$/i;

/** Reads "정하상관 J118", "J118", and from a custom entry "정하상관 118호", "J관 118" and "j 118". */
function read(line: string) {
	const text = line.trim();
	const named = NAMES.find(({ name }) => text.startsWith(name) && !/^[\p{L}\d]/u.test(text.slice(name.length)));
	const [, letters = '', number = ''] = ROOM.exec(named ? text.slice(named.name.length).trim() : text) ?? [];
	const prefix = letters.toUpperCase(), room = number.toUpperCase();
	const [code, floor] = PARTS[prefix] ?? [BUILDINGS[prefix] ? prefix : undefined, ''];
	if (code) return { code, room: floor + room, short: prefix + room };
	return { code: named?.code, room: letters ? '' : room, short: named && !letters && room && !BUILDINGS[named.code].short ? named.code + room : text };
}

/** The label on the map: the university's code, "J관" in Korean as on its own map, or a short name. */
export const buildingName = (code: string, locale: Locale) => BUILDINGS[code]?.short?.[locale === 'ko' ? 0 : 1] ?? (locale === 'ko' ? `${code}관` : code);

/** The catalogs write places out already. */
export const fullPlace = (where: string) => where.split('\n').map((line) => line.trim()).join('\n');

/** "정하상관 J118" and "Jeong Hasang Hall J118" are "J118". */
export const shortPlace = (line: string) => read(line).short;

export function building(line: string): Place | null {
	const { code, room } = read(line);
	return code ? { code, room } : null;
}

/** Writes the building before a room of the course list: "J118" is "정하상관 J118". */
export function namedPlace(room: string, locale: Locale): string {
	const { ko, en } = BUILDINGS[read(room).code ?? ''] ?? {};
	return [(locale === 'en' && en) || ko, room].filter(Boolean).join(' ');
}
