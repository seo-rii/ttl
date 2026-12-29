import type { Locale } from '../../lib/core/preferences.ts';
import type { Place } from '../school.ts';

interface Named {
	/** As the university's campus map has them. */
	ko: string;
	en: string;
	/** As a label on the map. */
	short?: readonly [ko: string, en: string];
}

/** The buildings on the campus map, by what the university writes before their rooms: "하-424" and "60주년-107". */
export const BUILDINGS: Record<string, Named> = {
	1: { ko: '본관', en: 'University Main Building', short: ['본관', 'Main'] },
	'2S': { ko: '2호관(2남·2동)', en: 'Building 2', short: ['2남·2동', '2S·2E'] },
	'2N': { ko: '2호관(2북)', en: 'Building 2', short: ['2북', '2N'] },
	'60주년': { ko: '60주년기념관', en: '60th Anniversary Hall', short: ['60주년', '60th Anniversary'] },
	4: { ko: '4호관', en: 'Building 4' },
	5: { ko: '5호관', en: 'Building 5' },
	6: { ko: '6호관', en: 'Building 6' },
	7: { ko: '7호관(학생회관)', en: 'Building 7 (Student Center)', short: ['7호관', 'Building 7'] },
	9: { ko: '9호관', en: 'Building 9' },
	C: { ko: 'C호관', en: 'Building C' },
	하: { ko: '하이테크센터', en: 'Inha Hi-Tech Center', short: ['하이테크', 'Hi-Tech'] },
	서: { ko: '서호관', en: 'West Lake Building', short: ['서호관', 'West Lake'] },
	M: { ko: '평생교육관/미래융합대학', en: 'Center for Continuing Education', short: ['평생교육관', 'Continuing Education'] },
	법전: { ko: '로스쿨관', en: 'Law School' },
	학술: { ko: '정석학술정보관', en: 'Jungseok Memorial Library', short: ['정석', 'Library'] },
	체육관: { ko: '하와이교포기념관', en: 'The Hawaiian Compatriots Memorial Hall (Hyunkyung Gymnasium)', short: ['하와이교포', 'Gymnasium'] },
	나: { ko: '나빌레관', en: 'Student Club Hall', short: ['나빌레관', 'Student Clubs'] },
	창업: { ko: '김현태 인하드림센터', en: 'Kim Hyun Tae Inha Dream Center', short: ['드림센터', 'Dream Center'] },
	학군단: { ko: '학군단', en: 'R.O.T.C. Building', short: ['학군단', 'R.O.T.C.'] },
	생1: { ko: '제1생활관(웅비재)', en: 'Woongbijae (Dormitory 1)', short: ['웅비재', 'Woongbijae'] }
};

/** The name without what is in brackets, "7호관" for "7호관(학생회관)". */
const plain = (name: string) => name.replace(/\s*\(.*/, '');

/** The wings of buildings 2 and 5 are written without a hyphen, and with a letter in English: "5남238" is "5S238". */
const WINGS: Record<string, string> = { 동: 'E', 서: 'W', 남: 'S', 북: 'N' };
const WING = /^(2[동남북ENS]|5[동서남북ENSW])(?:-?(\d{3}[A-Z]?)(?![\dA-Z])|$)/;

/** The room after the name of a building: "424", "041", "강당". */
const ROOM = /^[\s-]*([A-Z]?\d{3,4}[A-Z]?(?![\dA-Z])|강당)(?:호(?!관))?/;
const CODES = Object.keys(BUILDINGS);
/** Every name of a building but "2호관", which is two on the map, longest first. */
const NAMES = Object.entries(BUILDINGS)
	.filter(([, { en }]) => en !== 'Building 2')
	.flatMap(([code, { ko, en, short = [] }]) => [ko, plain(ko), en, plain(en), ...short].map((name) => ({ code, name })))
	.sort((a, b) => b.name.length - a.name.length);

interface Found {
	code: string;
	room: string;
	/** The university's own way to write it, "하-424". */
	label: string;
	/** Whether the line has the building's name. */
	named: boolean;
	/** What follows the room. */
	rest: string;
}

/** Reads "5남238", "하-424" and "하이테크센터 424호". */
function read(line: string): Found | null {
	const text = line.trim();
	const wing = WING.exec(text);
	if (wing) {
		const [label, part, number = ''] = wing;
		const room = part + number;
		return { code: part[0] === '5' ? '5' : /[북N]/.test(part) ? '2N' : '2S', room, label: room, named: false, rest: text.slice(label.length) };
	}
	for (const code of CODES) {
		const after = text.slice(code.length);
		const room = text.startsWith(code) && (code === '법전' || code === '학술' || after[0] === '-') && ROOM.exec(after);
		if (room) return { code, room: room[1], label: text.slice(0, code.length + room[0].length).replace(/호$/, ''), named: false, rest: after.slice(room[0].length) };
	}
	const found = NAMES.find(({ name }) => text.startsWith(name) && /^(?:$|[\s\d(-])/.test(text.slice(name.length)));
	if (!found) return null;
	const after = text.slice(found.name.length);
	const [matched = '', room = ''] = ROOM.exec(after) ?? [];
	const label = room ? `${found.code}${found.code === '법전' || found.code === '학술' ? '' : '-'}${room}` : found.name;
	return { code: found.code, room, label, named: true, rest: after.slice(matched.length) };
}

/** What the map calls a building. */
export const buildingName = (code: string, locale: Locale) => {
	const building = BUILDINGS[code];
	return building ? (building.short?.[locale === 'ko' ? 0 : 1] ?? building[locale]) : code;
};

/** A room as the English catalogs have it: "5남238" is "5S238 (Building 5)", and "하-424" is "하-424 (Inha Hi-Tech Center)". */
export function englishPlace(room: string): string {
	const found = read(room);
	if (!found || found.named) return room;
	return `${room.replace(/^([25])([동서남북])/, (_, number, side) => number + WINGS[side])} (${plain(BUILDINGS[found.code].en)})`;
}

/** Adds the building if it is not there: "하-424" is "하-424 (하이테크센터)". */
export function fullPlace(where: string): string {
	return where.split('\n').map((line) => {
		const text = line.trim(), found = read(text);
		if (!found || found.named || found.rest) return text;
		return `${text} (${plain(BUILDINGS[found.code][/^[25][ENSW]/.test(text) ? 'en' : 'ko'])})`;
	}).join('\n');
}

/** "하-424", without the building. */
export const shortPlace = (line: string) => read(line)?.label ?? line.trim();

export function building(line: string): Place | null {
	const found = read(line);
	return found && { code: found.code, room: found.room };
}
