import type { Place } from '../school.ts';

// Both teaching wings share a footprint on the campus map. Keep the wing on the label.
// https://www.dnue.ac.kr/kor/CMS/Board/Board.do?board_seq=18603&mCode=MN226&mgr_seq=30&mode=view
const WINGS: Record<string, [string, string]> = {
	교: ['상록교육관', 'Sangnok Education Hall'],
	미: ['상록미래관', 'Sangnok Future Hall'],
	예: ['상록예술관', 'Sangnok Arts Hall'],
	특: ['특수통합교육관', 'Special and Inclusive Education'],
	인: ['인문사회관', 'Humanities and Social Sciences']
};
const SPORTS: Record<string, [string, string, string, string]> = {
	P1: ['체', '1F', '체육관 1층', 'Gymnasium 1F'],
	P2: ['미', '135', '상록미래관 135호', 'Sangnok Future Hall 135'],
	P4: ['체', '2F', '체육관 2층', 'Gymnasium 2F'],
	김나지움: ['김', '', '김나지움', 'Gymnasium II']
};

export const shortPlace = (line: string) => line.trim().replace(/\s+\([^()]+\)$/, '').replace(/^p(\d)$/, 'P$1');

export function building(line: string): Place | null {
	const text = shortPlace(line);
	if (Object.hasOwn(SPORTS, text)) {
		const [code, room] = SPORTS[text];
		return { code, room };
	}
	const match = /^([교미예특인])(\d{3,4})$/.exec(text);
	if (!match) return null;
	const [, wing, room] = match;
	return { code: wing === '예' ? '미' : wing, room: wing === '예' ? wing + room : room };
}

export function namedPlace(line: string, locale: 'ko' | 'en') {
	const key = shortPlace(line);
	const name = Object.hasOwn(SPORTS, key) ? SPORTS[key][locale === 'ko' ? 2 : 3] : WINGS[key[0]]?.[locale === 'ko' ? 0 : 1];
	return name && name !== key ? key + ' (' + name + ')' : key;
}

export function fullPlace(where: string) {
	return where.split('\n').map((line) => line.endsWith(')') ? line : namedPlace(line, 'ko')).join('\n');
}
