import type { Locale } from '../../lib/core/preferences.ts';
import type { Place } from '../school.ts';

interface Named {
	/** As the university's campus map has it. */
	ko: string;
	/** As the university's English pages and its English map have it. */
	en: string;
	/** As a label on the map, where the name is too long for one. */
	short?: readonly [ko: string, en: string];
	/** What the numbers of its rooms begin with: "K344" is a room of 문화관. */
	letters?: string;
}

/** The buildings on the campus map, by the university's numbers for them, or by their names where no course list has one. */
export const BUILDINGS: Record<string, Named> = {
	101: { ko: '학술관', en: 'Haksul Hall', letters: 'S' },
	102: { ko: '문화관', en: 'Munhwa Hall', letters: 'K' },
	201: { ko: '사회과학관·경영관', en: 'Social Science Building · Business Building', short: ['사회과학·경영관', 'Social Science · Business'], letters: 'ML' },
	207: { ko: '혜화관', en: 'Hyehwa Hall' },
	301: { ko: '본관', en: 'Main Building', letters: 'C' },
	302: { ko: '다향관', en: 'Dahyang Hall' },
	303: { ko: '법학관·만해관', en: 'Law Building · Manhae Hall', short: ['법학·만해관', 'Law · Manhae'], letters: 'B' },
	307: { ko: '명진관', en: 'Myeongjin Hall', letters: 'A' },
	308: { ko: '과학관', en: 'Science Building', short: ['과학관', 'Science'], letters: 'D' },
	310: { ko: '중앙도서관', en: 'Central Library' },
	401: { ko: '신공학관', en: 'Engineering Building II', short: ['신공학관', 'Engineering II'] },
	// In English like Hyehwa Annex, as the university's pages leave this one out.
	403: { ko: '원흥별관', en: 'Wonheung Annex', letters: 'R' },
	405: { ko: '원흥관', en: 'Wonheung Hall', letters: 'EF' },
	407: { ko: '정보문화관P', en: 'Information & Cultural Hall P', short: ['정보문화관P', 'Info & Culture P'], letters: 'P' },
	408: { ko: '정보문화관Q', en: 'Information & Cultural Hall Q', short: ['정보문화관Q', 'Info & Culture Q'], letters: 'Q' },
	501: { ko: '학림관', en: 'Haklim Hall', letters: 'J' },
	502: { ko: '체육관', en: 'Gymnasium' },
	508: { ko: '계산관A', en: 'Gyesan Hall A' },
	계산관B: { ko: '계산관B', en: 'Gyesan Hall B' },
	학생회관: { ko: '학생회관', en: 'Student Union' },
	상록원: { ko: '상록원', en: 'Sanglokwon' },
	혜화별관: { ko: '혜화별관', en: 'Hyehwa Annex' },
	정각원: { ko: '정각원', en: 'Jeonggakwon' },
	// The university has no English names for these two.
	반야관: { ko: '반야관·명심관', en: 'Banyagwan · Myeongsimgwan', short: ['반야·명심관', 'Banyagwan'] },
	박물관: { ko: '박물관', en: 'University Museum', short: ['박물관', 'Museum'] },
	남산학사: { ko: '남산학사', en: 'Namsan Residence Hall', short: ['남산학사', 'Namsan Residence'] }
};

/** The two that are one outline on the map, each with its own number in the course list. */
const HALVES: Record<string, readonly [ko: string, en: string]> = {
	201: ['사회과학관', 'Social Science Building'],
	202: ['경영관', 'Business Building']
};

/** Buildings with classes that are elsewhere, or that the campus map does not have. */
const OTHERS: Record<string, readonly [ko: string, en: string, campus?: readonly [ko: string, en: string]]> = {
	204: ['수영장', 'Swimming Pool'],
	601: ['충무로영상센터', 'Chungmuro Digital Image & Contents Center'],
	602: ['충무로영상센터 신관', 'Chungmuro Digital Image & Contents Center Annex'],
	1102: ['종합강의동', '종합강의동', ['바이오메디캠퍼스', 'Bio-Medi Campus']],
	1103: ['약학관', '약학관', ['바이오메디캠퍼스', 'Bio-Medi Campus']],
	1104: ['상영바이오관', '상영바이오관', ['바이오메디캠퍼스', 'Bio-Medi Campus']]
};

/** "K344(학술/문화관 102-344 344 강의실)": what is on the door, and the building with the number of the room in it. */
const LISTED = /^([^(]*)\(\S.*? (\d{3,4})-(\S+)\s*(.*)\)$/;

/**
 * Writes a room of the course list with the building's own name before it, as the list has one name for two of them:
 * "문화관 K344", "사회과학관 M306 (201-322)" if the two numbers differ, "과학관 407 일반화학실험실A", and "정보문화관 P201" for one in P.
 */
export function namedPlace(text: string, locale: Locale): string {
	const [, door = '', number, room = '', kind = ''] = LISTED.exec(text) ?? [];
	const [ko, en, campus] = OTHERS[number] ?? HALVES[number] ?? [BUILDINGS[number]?.ko, BUILDINGS[number]?.en];
	const building = locale === 'ko' ? ko : en;
	// "(기타건물 A41098001 대운동장)"
	if (!building) return text.replace(/^\(.* ([^ ]+)\)$/, '$1');
	const label = door.trim() || room;
	// What the room is, unless it is a plain classroom. It is only in Korean.
	const own = kind.replace(/_스마트|\(고양캠퍼스\)/g, '').replaceAll('_', ' ').replace(new RegExp(`^(?:(?:${label}|${room}|\\([A-Z]\\)|${building})(?:\\s+|$))+`), '').trim();
	const name = locale === 'ko' && own !== '강의실' && !label.includes(own) ? own : '';
	const inside = label.replace(/^[A-Z](?=\d)/, '') === room || label === room ? '' : `(${number}-${room})`;
	return [building.replace(new RegExp(` ?${label[0]}$`), ''), label, name, inside, campus && `(${campus[locale === 'ko' ? 0 : 1]})`].filter(Boolean).join(' ');
}

/** Every way to write a building with what is short for it, longest first. "법학관" and "만해관" are one on the map. */
const NAMES = Object.entries(BUILDINGS)
	.flatMap(([code, { ko, en, short = [ko, en] }]) => [
		...[ko, ...ko.split('·'), short[0]].map((name) => ({ code, name, label: name })),
		...[en, ...en.split(' · '), short[1]].map((name) => ({ code, name, label: name === en ? short[1] : name.replace(/(?<=Science|Business) Building$/, '') }))
	])
	// The letter of the room says which of the two it is.
	.concat(['정보문화관', 'Information & Cultural Hall'].map((name) => ({ code: '', name, label: name })))
	.sort((a, b) => b.name.length - a.name.length);
const LETTERS = new Map(Object.entries(BUILDINGS).flatMap(([code, { letters = '' }]) => [...letters].map((letter) => [letter, code] as const)));

/** "K344", "B162-1", "3107" and "B187". */
const ROOM = /^([A-Z]?)(\d{2,4}(?:-\d)?)(?:호(?!관))?(?![\dA-Za-z])/;

/** Reads "문화관 K344", "K344", "신공학관 3107호" and "학술관 B187 영산회상실". */
function read(line: string): { code: string; room: string; label?: string } | null {
	const text = line.trim();
	const found = NAMES.find(({ code, name }) => text.startsWith(name) && /^(?:$|[\s\dA-Z(])/.test(text.slice(name.length))
		// The P of "Information & Cultural Hall P201" is that of the room.
		&& !(BUILDINGS[code]?.letters?.includes(name.at(-1)!) && /^\d/.test(text.slice(name.length))));
	const [, letter = '', number = ''] = ROOM.exec(found ? text.slice(found.name.length).trim() : text) ?? [];
	const code = found?.code || LETTERS.get(letter);
	return code && (found || number) ? { code, room: letter + number, label: found?.label } : null;
}

/** What the map calls a building. */
export const buildingName = (code: string, locale: Locale) => {
	const building = BUILDINGS[code];
	return building ? (building.short?.[locale === 'ko' ? 0 : 1] ?? building[locale]) : code;
};

/** The catalogs write places out already. "K344" of a custom entry is "문화관 K344". */
export const fullPlace = (where: string) => where.split('\n').map((line) => {
	const text = line.trim(), found = read(text);
	return found && !found.label ? `${BUILDINGS[found.code].ko} ${text}` : text;
}).join('\n');

/** "K344" says the building already, and "신공학관 3107" does not without its name. */
export function shortPlace(line: string): string {
	const text = line.trim(), found = read(text);
	if (!found) return text.replace(/ \([^)]*\)/g, '').replace(/^(\S+(?: 신관)? [A-Z]?[\dA-Z-]*\d) .*/, '$1');
	const { code, room, label } = found;
	return room && BUILDINGS[code].letters?.includes(room[0]) ? room : [label, room].filter(Boolean).join(' ');
}

export function building(line: string): Place | null {
	const found = read(line);
	return found && { code: found.code, room: found.room };
}
