import type { Place } from '../school.ts';

interface Named {
	/** As the catalogs write it, before the room. */
	ko: string;
	en: string;
	/** What fits on a timetable block. */
	short: readonly [ko: string, en: string];
}

/**
 * The buildings that the catalogs name, by their code on the campus map. The catalogs only have the Korean
 * names. The codes and the English names are from OpenStreetMap, whose buildings have the same or almost the same names.
 */
export const BUILDINGS: Record<string, Named> = {
	C2: { ko: '전기전자컴퓨터공학부B', en: 'Electrical Engineering & Computer Science Bldg. B', short: ['전컴B동', 'EECS B'] },
	C4: { ko: '금호정보통신연구동', en: 'Kumho Hall', short: ['금호관', 'Kumho Hall'] },
	C7: { ko: '삼성환경연구동', en: 'Samsung Environment Science & Research Bldg.', short: ['삼성환경동', 'Samsung Env.'] },
	C9: { ko: '다산빌딩', en: 'Dasan Bldg.', short: ['다산빌딩', 'Dasan'] },
	C10: { ko: '신재생에너지연구동', en: 'Renewable Energy Research Bldg.', short: ['신재생동', 'RISE'] },
	E2: { ko: '실험동물자원센터', en: 'Laboratory Animal Resource Center', short: ['실험동물센터', 'Lab. Animal'] },
	E3: { ko: '산학협력연구관', en: 'Research Institute of University Industry Cooperation', short: ['산학협력관', 'Univ.-Industry'] },
	E9: { ko: '제2학생회관', en: 'Student Union Bldg. 2', short: ['2학생회관', 'Student Union 2'] },
	E11: { ko: '지스트대학기숙사A동', en: 'GIST College Dormitory A', short: ['기숙사A동', 'Dormitory A'] },
	N1: { ko: '중앙도서관', en: 'Central Library', short: ['도서관', 'Library'] },
	N4: { ko: '지스트대학A동', en: 'GIST College Bldg. A', short: ['대학A동', 'College A'] },
	N5: { ko: '지스트대학B동', en: 'GIST College Bldg. B', short: ['대학B동', 'College B'] },
	N6: { ko: '지스트대학C동', en: 'GIST College Bldg. C', short: ['대학C동', 'College C'] },
	S1: { ko: '기계로봇공학부', en: 'Mechanical Engineering Bldg.', short: ['기계동', 'Mechanical'] },
	S3: { ko: '생명과학부', en: 'Life Sciences Bldg.', short: ['생명동', 'Life Sci.'] },
	S4: { ko: '금호생명과학연구동', en: 'Kumho Research Hall', short: ['금호연구관', 'Kumho Research'] },
	S5: { ko: '신소재공학부', en: 'Material Science & Engineering Bldg.', short: ['신소재동', 'Materials'] },
	S6: { ko: '환경에너지공학부', en: 'Earth Sciences & Environmental Engineering Bldg.', short: ['환경동', 'Environment'] },
	S7: { ko: 'AI대학원동', en: 'AI Graduate School', short: ['AI대학원', 'AI School'] },
	W1: { ko: '오룡관', en: 'Oryong Hall', short: ['오룡관', 'Oryong Hall'] }
};

/** The code that `fullPlace` puts before a building, or that a custom entry begins with. */
const CODE = /^\s*(?:\(([CENSW]\d{1,2})\)|([CENSW]\d{1,2})(?!\S))\s*/i;

function read(line: string) {
	const coded = CODE.exec(line);
	const text = line.slice(coded?.[0].length ?? 0).trim();
	const [code, names] = Object.entries(BUILDINGS).find(([, { ko, en }]) => text.startsWith(ko) || text.startsWith(en)) ?? [];
	const korean = !!names && text.startsWith(names.ko);
	const rest = names ? text.slice(names[korean ? 'ko' : 'en'].length) : text;
	return {
		code: coded ? (coded[1] ?? coded[2]).toUpperCase() : code,
		names,
		short: names?.short[korean ? 0 : 1],
		// "112" in "(학제융합연구동)(112)", "B101~104" in "(B101~104(해림홀))", and "107" in " 107호".
		room: /(?:^|[\s(])([A-Z]?\d[\dA-Z~-]*)/i.exec(rest)?.[1] ?? ''
	};
}

/** Puts the code on the map before a building: "(N4) 지스트대학A동(107)". */
export function fullPlace(where: string): string {
	return where.trim().split('\n').map((line) => {
		const { code, names } = read(line);
		return names && !CODE.test(line) ? `(${code}) ${line.trim()}` : line;
	}).join('\n');
}

/** "(N4) 지스트대학A동(107)" is "대학A동 107", and "자연과학동(203)", which has no code, is "자연과학동 203". */
export function shortPlace(line: string): string {
	const { short, room } = read(line);
	return short ? [short, room].filter(Boolean).join(' ') : line.trim().replace(/^([^\s()]+)\(([^()]+)\)$/, '$1 $2');
}

/** Reads what `fullPlace` writes, or "N4 107" from a custom entry. */
export function building(line: string): Place | null {
	const { code, room } = read(line);
	return code ? { code, room } : null;
}

/** The same place in English, as far as the building has an English name. */
export function englishPlace(line: string): string {
	const { names, room } = read(line);
	return names ? `${names.en}${room && ` (${room})`}` : line;
}
