import type { Locale } from '../../lib/core/preferences.ts';
import type { Place } from '../school.ts';

interface Named {
	/** As the university's campus map has them in both languages. */
	ko: string;
	en: string;
	/** As a label on the map. */
	short?: readonly [ko: string, en: string];
	/** What the course list writes before its rooms, "공" of "공A1510" (강의실 표기 안내). */
	rooms?: readonly string[];
}

/** The buildings by their numbers on the campus map, and those that have none by what is before their rooms. */
export const BUILDINGS: Record<string, Named> = {
	1: { ko: '행정관', en: 'Administration Building', short: ['행정관', 'Administration'] },
	2: { ko: '경영관', en: 'Business Administration Building', short: ['경영관', 'Business'], rooms: ['경영'] },
	3: { ko: '상허연구관', en: 'College of Business Administration', short: ['상허연구관', 'Sang-huh'], rooms: ['상허관'] },
	4: { ko: '교육과학관', en: 'Education Science Building', short: ['교육과학관', 'Education'], rooms: ['사'] },
	5: { ko: '예술문화관', en: 'Art & Design Building', short: ['예술문화관', 'Art & Design'], rooms: ['예'] },
	6: { ko: '언어교육원', en: 'Konkuk Language Institute', short: ['언어교육원', 'Language Institute'], rooms: ['언어원'] },
	7: { ko: '박물관', en: 'University Museum', short: ['박물관', 'Museum'] },
	8: { ko: '법학관', en: 'Law School Building', short: ['법학관', 'Law School'], rooms: ['종강', '법'] },
	9: { ko: '상허기념도서관', en: 'Sanghuh Memorial Library', short: ['상허기념도서관', 'Library'] },
	10: { ko: '의생명과학연구관', en: 'Biomedical Science Building', short: ['의생명과학연구관', 'Biomedical'], rooms: ['의'] },
	11: { ko: '생명과학관', en: 'Life Science Building', short: ['생명과학관', 'Life Science'], rooms: ['생'] },
	12: { ko: '동물생명과학관', en: 'Animal Science Building', short: ['동물생명과학관', 'Animal Science'], rooms: ['동'] },
	13: { ko: '입학정보관', en: 'Admissions & Information Technology Building', short: ['입학정보관', 'Admissions'], rooms: ['입'] },
	14: { ko: '산학협동관', en: 'Industry-University Cooperation Building', short: ['산학협동관', 'Cooperation'], rooms: ['산학'] },
	15: { ko: '수의학관', en: 'Veterinary Medicine Building', short: ['수의학관', 'Veterinary'], rooms: ['수'] },
	16: { ko: '새천년관', en: 'New Millennium Hall', short: ['새천년관', 'New Millennium'], rooms: ['새'] },
	17: { ko: '건축관', en: 'Architecture Building', short: ['건축관', 'Architecture'], rooms: ['건'] },
	18: { ko: '해봉부동산학관', en: 'Hae-Bong Real Estate Building', short: ['부동산학관', 'Real Estate'], rooms: ['부'] },
	19: { ko: '인문학관', en: 'Liberal Arts Building', short: ['인문학관', 'Liberal Arts'], rooms: ['문', '연구동'] },
	20: { ko: '학생회관', en: 'Student Union Building', short: ['학생회관', 'Student Union'] },
	21: { ko: '공학관', en: 'Engineering Building', short: ['공학관', 'Engineering'], rooms: ['공'] },
	22: { ko: '신공학관', en: 'New Engineering Building', short: ['신공학관', 'New Engineering'], rooms: ['신공'] },
	23: { ko: '과학관', en: 'Science Building', short: ['과학관', 'Science'], rooms: ['이'] },
	24: { ko: '창의관', en: 'Chang-ui Building', short: ['창의관', 'Chang-ui'], rooms: ['창'] },
	26: { ko: '쿨하우스', en: 'KU:L House' },
	// These have no number, and no English name on the university's pages.
	성신: { ko: '성신재', en: 'Seongsinjae', rooms: ['성신'] },
	공예: { ko: '공예관', en: 'Crafts Building', short: ['공예관', 'Crafts'], rooms: ['공예'] },
	중장비: { ko: '중장비실험동', en: 'Heavy Equipment Laboratory', short: ['중장비실험동', 'Equipment Lab'], rooms: ['중장비'] },
	체육관: { ko: '실내체육관', en: 'Gymnasium', rooms: ['체육관'] }
};

/** Buildings of the course list that no map has by name. */
const ELSEWHERE: Record<string, Named> = {
	공별: { ko: '공학관 별관', en: 'Engineering Building Annex', rooms: ['공별'] },
	농: { ko: '생명과학관 부속동', en: 'Life Science Building Annex', rooms: ['농'] }
};

const ALL = { ...BUILDINGS, ...ELSEWHERE };

/** The room after the name of a building: "A1510", "105-1", "B101", "C_B182". */
const ROOM = /^\s*((?:[A-Z]_)?[A-Z]?\d{2,4}(?:-\d+)?(?![\dA-Z]))호?/;
const longest = (a: { name: string }, b: { name: string }) => b.name.length - a.name.length;
const PREFIXES = Object.entries(ALL).flatMap(([code, { rooms = [] }]) => rooms.map((name) => ({ code, name }))).sort(longest);
const NAMES = Object.entries(ALL).flatMap(([code, { ko, en, short = [] }]) => [ko, en, ...short].map((name) => ({ code, name }))).sort(longest);

interface Found {
	code: string;
	room: string;
	/** The university's own way to write it, "공A1510", or the name of the building. */
	label: string;
	/** Whether the line has the building's name. */
	named: boolean;
	/** What follows the room. */
	rest: string;
}

/** Reads "공A1510" and "공학관 A1510호". */
function read(line: string): Found | null {
	const text = line.trim();
	for (const { code, name } of PREFIXES) {
		const match = text.startsWith(name) && ROOM.exec(text.slice(name.length));
		if (!match) continue;
		const [matched, number] = match;
		// The rooms of 연구동, a wing of 인문학관, could be taken for others there.
		return { code, room: name === '연구동' ? name + number : number, label: name + number, named: false, rest: text.slice(name.length + matched.length) };
	}
	const found = NAMES.find(({ name }) => text.startsWith(name) && /^(?:$|[\s\d(A-Z])/.test(text.slice(name.length)));
	if (!found) return null;
	const after = text.slice(found.name.length);
	const [matched = '', room = ''] = ROOM.exec(after) ?? [];
	const prefix = ALL[found.code].rooms?.[0];
	return { code: found.code, room, label: room && prefix ? prefix + room : found.name + matched, named: true, rest: after.slice(matched.length) };
}

/** What the map calls a building. */
export const buildingName = (code: string, locale: Locale) => {
	const building = ALL[code];
	return building ? (building.short?.[locale === 'ko' ? 0 : 1] ?? building[locale]) : code;
};

const withName = (line: string, locale: Locale) => {
	const text = line.trim(), found = read(text);
	return !found || found.named || found.rest ? text : `${text} (${ALL[found.code][locale]})`;
};

/** A room as the English catalogs have it: "공A1510 (Engineering Building)". */
export const englishPlace = (room: string) => withName(room, 'en');

/** Adds the building if it is not there: "공A1510" is "공A1510 (공학관)". */
export const fullPlace = (where: string) => where.split('\n').map((line) => withName(line, 'ko')).join('\n');

/** "공A1510", without the building. */
export const shortPlace = (line: string) => read(line)?.label ?? line.trim();

export function building(line: string): Place | null {
	const found = read(line);
	return found && { code: found.code, room: found.room };
}
