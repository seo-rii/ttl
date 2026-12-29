import type { Locale } from '../../lib/core/preferences.ts';
import type { Place } from '../school.ts';

interface Named {
	/** As the university's campus map has them. */
	ko: string;
	en: string;
	/** As a label on the map. */
	short?: readonly [ko: string, en: string];
}

/** The buildings on the campus map, by the numbers that the university writes before their rooms: "1-208". */
export const BUILDINGS: Record<string, Named> = {
	1: { ko: '전농관', en: 'Cheonnong Hall', short: ['전농관', 'Cheonnong'] },
	3: { ko: '건설공학관', en: 'Architecture and Civil Engineering Building', short: ['건설공학관', 'Civil Eng.'] },
	4: { ko: '창공관', en: 'Changgong Hall', short: ['창공관', 'Changgong'] },
	5: { ko: '인문학관', en: 'Humanities Building', short: ['인문학관', 'Humanities'] },
	6: { ko: '배봉관', en: 'Baebong Hall', short: ['배봉관', 'Baebong'] },
	7: { ko: '대학본부', en: 'University Center', short: ['대학본부', 'Univ. Center'] },
	8: { ko: '자연과학관', en: 'Natural Science Building', short: ['자연과학관', 'Natural Science'] },
	10: { ko: '경농관', en: 'Kyongnong Hall', short: ['경농관', 'Kyongnong'] },
	11: { ko: '창의혁신관', en: 'Creative Innovation Building', short: ['창의혁신관', 'Creative Innov.'] },
	12: { ko: '학생회관', en: 'Student Hall' },
	13: { ko: '시대인재관', en: 'Sidae Leaders Building', short: ['시대인재관', 'Sidae Leaders'] },
	14: { ko: '과학기술관', en: 'Science and Technology Building', short: ['과학기술관', 'Science & Tech.'] },
	15: { ko: '21세기관', en: '21st Century Building', short: ['21세기관', '21st Century'] },
	16: { ko: '조형관', en: 'Design and Sculpture Building', short: ['조형관', 'Design'] },
	18: { ko: '자작마루', en: 'Birch Hall' },
	19: { ko: '정보기술관', en: 'Information and Technology Building', short: ['정보기술관', 'Information Tech.'] },
	20: { ko: '법학관', en: 'Law School' },
	21: { ko: '중앙도서관', en: 'Main Library', short: ['중앙도서관', 'Library'] },
	22: { ko: '생활관', en: 'Student Dormitory', short: ['생활관', 'Dormitory'] },
	23: { ko: '건축구조실험동', en: 'Building Structure Experimental Building', short: ['건축실험동', 'Building Lab'] },
	24: { ko: '토목구조실험동', en: 'Civil Engineering Structure Experimental Building', short: ['토목실험동', 'Civil Eng. Lab'] },
	25: { ko: '미디어관', en: 'Media Building', short: ['미디어관', 'Media'] },
	27: { ko: '대강당', en: 'Main Auditorium', short: ['대강당', 'Auditorium'] },
	28: { ko: '운동장', en: 'Main Stadium', short: ['운동장', 'Stadium'] },
	29: { ko: '박물관', en: 'University Museum', short: ['박물관', 'Museum'] },
	32: { ko: '웰니스센터', en: 'Wellness Center', short: ['웰니스센터', 'Wellness'] },
	33: { ko: '미래관', en: 'Mirae Hall' },
	34: { ko: '국제학사', en: 'International House', short: ['국제학사', "Int'l House"] },
	35: { ko: '음악관', en: 'Music Building', short: ['음악관', 'Music'] },
	36: { ko: '어린이집', en: 'Daycare Center', short: ['어린이집', 'Daycare'] },
	37: { ko: '100주년기념관', en: 'The Centennial Memorial Hall', short: ['100주년기념관', 'Centennial Hall'] },
	38: { ko: '스마트연구동', en: 'Smart Experimental Building', short: ['스마트연구동', 'Smart Lab'] },
	39: { ko: '시대융합관', en: 'UOS Innovation Complex', short: ['시대융합관', 'Innovation'] },
	81: { ko: '자동화온실', en: 'Automation Greenhouse', short: ['자동화온실', 'Greenhouse'] }
};

/**
 * A room as the course list has it: "1-208", "33-B203", "37-나601" in the wing 나동, and "3-211-1". Several rooms in one are
 * written with only the digits that differ, "15-135,36".
 */
const ROOM = /^(\d{1,2})-((?:[가-다]|[A-Z])?\d{2,4}[A-Z]?(?:-\d{1,2})?(?:,\d{1,4})*)(?![\dA-Z])/;

/** Every name of a building, longest first, for places that someone writes. */
const NAMES = Object.entries(BUILDINGS)
	.flatMap(([code, { ko, en, short = [] }]) => [ko, en, ...short].map((name) => ({ code, name })))
	.sort((a, b) => b.name.length - a.name.length);

interface Found {
	code: string;
	room: string;
	/** Whether the line has the building's name. */
	named: boolean;
}

/** Reads "1-208", "1-208 (전농관)" and "전농관 208호". */
function read(line: string): Found | null {
	const text = line.trim();
	const [matched, code, room] = ROOM.exec(text) ?? [];
	if (matched) return BUILDINGS[code] ? { code, room, named: text.length > matched.length } : null;
	const found = NAMES.find(({ name }) => text.startsWith(name) && /^(?:$|[\s\dB(-])/.test(text.slice(name.length)));
	if (!found) return null;
	return { code: found.code, room: /^[\s-]*(\S*?)호?$/.exec(text.slice(found.name.length))?.[1] ?? '', named: true };
}

/** What the map calls a building. */
export const buildingName = (code: string, locale: Locale) => {
	const building = BUILDINGS[code];
	return building ? (building.short?.[locale === 'ko' ? 0 : 1] ?? building[locale]) : code;
};

/** Adds the building if it is not there: "1-208" is "1-208 (전농관)", or "1-208 (Cheonnong Hall)" in the English catalogs. */
export function withBuilding(line: string, locale: Locale): string {
	const text = line.trim(), found = read(text);
	return found && !found.named ? `${text} (${BUILDINGS[found.code][locale]})` : text;
}

export const fullPlace = (where: string) => where.split('\n').map((line) => withBuilding(line, 'ko')).join('\n');

/** "1-208", without the building. */
export function shortPlace(line: string): string {
	const found = read(line);
	return found?.room ? `${found.code}-${found.room}` : line.trim();
}

export function building(line: string): Place | null {
	const found = read(line);
	return found && { code: found.code, room: found.room };
}
