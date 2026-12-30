import type { Locale } from '../../lib/core/preferences.ts';
import type { Place } from '../school.ts';

interface Named {
	ko: string;
	en: string;
	short: readonly [ko: string, en: string];
	aliases?: string[];
}

/** The codes of POSTECH's campus map, with the names used in its course list.
 * https://adm-u.postech.ac.kr/wp-content/uploads/2025/04/2026_Admission_Guide.pdf#page=31 */
export const BUILDINGS: Record<string, Named> = {
	'M-01': { ko: '대학본관', en: 'Administration Building', short: ['본관', 'Main'] },
	'M-02': { ko: '제1공학관', en: 'Engineering Building 1', short: ['1공학관', 'Eng. 1'] },
	'M-03': { ko: '무은재기념관', en: 'Mueunjae Memorial Hall', short: ['무은재관', 'Mueunjae'], aliases: ['무은재'] },
	'M-04': { ko: '제2공학관', en: 'Engineering Building 2', short: ['2공학관', 'Eng. 2'] },
	'M-05': { ko: '제4공학관', en: 'Engineering Building 4', short: ['4공학관', 'Eng. 4'] },
	'M-06': { ko: '학생회관', en: 'Student Union', short: ['학생회관', 'Union'] },
	'M-07': { ko: '제5공학관', en: 'Engineering Building 5', short: ['5공학관', 'Eng. 5'] },
	'M-08': { ko: '제3공학관', en: 'Engineering Building 3', short: ['3공학관', 'Eng. 3'] },
	'M-09': { ko: '대강당', en: 'Auditorium', short: ['대강당', 'Auditorium'] },
	'M-10': { ko: '수리과학관', en: 'Mathematical Sciences Building', short: ['수리관', 'Math'] },
	'M-12': { ko: '인공지능연구원', en: 'Institute of Artificial Intelligence', short: ['인공지능', 'AI'] },
	'M-13': { ko: 'LG연구동', en: 'LG Research Building', short: ['LG연구동', 'LG'] },
	'M-14': { ko: '환경공학동', en: 'Environmental Engineering Building', short: ['환경동', 'Env. Eng.'] },
	'M-15': { ko: '운동장', en: 'Athletic Field', short: ['운동장', 'Field'], aliases: ['축구장'] },
	'M-16': { ko: 'POSCO 국제관', en: 'POSCO International Center', short: ['국제관', 'POSCO'] },
	'D-06': { ko: '체육관', en: 'Gymnasium', short: ['체육관', 'Gym'] },
	'D-07': { ko: '포스플렉스', en: 'POSPLEX', short: ['포스플렉스', 'POSPLEX'] },
	'E-02': { ko: '나노융합기술원', en: 'National Institute for Nanomaterials Technology', short: ['나노융합', 'NINT'] },
	'E-03': { ko: '생명과학관', en: 'Life Sciences Building', short: ['생명관', 'Life Sci.'] },
	'E-05': { ko: '기계실험동', en: 'Mechanical Engineering Laboratory', short: ['기계실험동', 'ME Lab'] },
	'E-07': { ko: '제2실험동', en: 'Laboratory Building 2', short: ['2실험동', 'Lab 2'], aliases: ['제2실험관'] },
	'E-08': { ko: '제1실험동', en: 'Laboratory Building 1', short: ['1실험동', 'Lab 1'], aliases: ['제1실험관'] },
	'E-09': { ko: '화학관', en: 'Chemistry Building', short: ['화학관', 'Chem.'] },
	'R-04': { ko: 'RIST3동', en: 'RIST Building 3', short: ['RIST3동', 'RIST 3'], aliases: ['RIST 3동'] },
	'S-01': { ko: '박태준학술정보관', en: 'Tae-Joon Park Digital Library', short: ['학술정보관', 'TJ Park Lib.'], aliases: ['도서관'] },
	'S-02': { ko: 'C5', en: 'C5', short: ['C5', 'C5'] },
	'S-03': { ko: '지곡연구동', en: 'Jigok Research Building', short: ['지곡연구동', 'Jigok'] },
	'S-04': { ko: '생명공학연구센터', en: 'POSTECH Biotech Center', short: ['생명공학', 'Biotech'] },
	'S-07': { ko: '철강공학동', en: 'Graduate Institute of Ferrous Technology', short: ['철강동', 'GIFT'], aliases: ['철강대학원'] },
	'S-08': { ko: '바이오오픈이노베이션센터', en: 'Bio Open Innovation Center', short: ['바이오센터', 'BOIC'] },
	'S-09': { ko: '체인지업그라운드', en: 'CHANGeUP GROUND', short: ['체인지업', 'CHANGeUP'] }
};

const names = Object.entries(BUILDINGS).flatMap(([code, { ko, en, short, aliases = [] }]) =>
	[code, ko, en, ...short, ...aliases].map((name) => ({ code, name }))
).sort((a, b) => b.name.length - a.name.length);

/** "제1실험동 [302-1호]세미나실", "지곡연구동 310호" and a hand-written "S-01 506". */
export function building(line: string): Place | null {
	const text = line.trim();
	// PLMS omits the wing in "RIST[3326호]".
	const found = /^RIST\s*\[3\d{3}/.test(text) ? { code: 'R-04', name: 'RIST' } :
		names.find(({ name }) => text.toLowerCase().startsWith(name.toLowerCase()) && /^(?:$|[\s[(])/.test(text.slice(name.length)));
	if (!found) return null;
	const rest = text.slice(found.name.length);
	const room = /\[([A-Z]?\d[\dA-Z/-]*)호?\]/i.exec(rest)?.[1] ?? /^\s*([A-Z]?\d[\dA-Z/-]*)호?/i.exec(rest)?.[1] ?? '';
	return { code: found.code, room };
}

export const buildingName = (code: string, locale: Locale) => BUILDINGS[code]?.short[locale === 'ko' ? 0 : 1] ?? code;

export const fullPlace = (where: string) => where.trim();

export function shortPlace(line: string): string {
	const found = building(line);
	return found ? [buildingName(found.code, /[가-힣]/.test(line) ? 'ko' : 'en'), found.room].filter(Boolean).join(' ') : line.trim();
}

/** PLMS leaves some English buildings blank and uses earlier names for others. Use the Korean room for both. */
export function englishPlace(line: string): string {
	const found = building(line);
	if (!found) return line.replace(/^온라인 강의실/, 'Online classroom').replace(/호\]/, ']');
	return [BUILDINGS[found.code].en, found.room].filter(Boolean).join(' ');
}
