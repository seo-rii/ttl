import type { Locale } from '../../lib/core/preferences.ts';
import type { Place } from '../school.ts';

const named = (ko: string, en: string, abbreviation: string) => ({ ko, en, short: [ko, abbreviation] as const });

/** 수강편람 and the "Name of Venue" sheet of the fall timetable.
 * For 우214–216 see https://dept.sejong.ac.kr/aiitdpt/intro/professor.do. */
export const BUILDINGS: Record<string, ReturnType<typeof named>> = {
	집: named('집현관', 'Jiphyeon-gwan', 'Jip'),
	군: named('군자관', 'Gunja-gwan', 'Gun'),
	광: named('광개토관', 'Gwanggaeto-gwan', 'Gwang'),
	충: named('충무관', 'Chungmu-gwan', 'Chung'),
	영: named('영실관', 'Yeongsil-gwan', 'Yeong'),
	율: named('율곡관', 'Yulgok-gwan', 'Yul'),
	애: named('애지헌', 'Aejiheon Chapel', 'Ae'),
	대: named('대양홀', 'Daeyang Hall', 'Dae'),
	용: named('용덕관', 'Yongdeok-gwan', 'Yong'),
	진: named('진관홀', 'Jingwan Hall', 'Jin'),
	모: named('모짜르트홀', 'Mozart Hall', 'Mo'),
	세: named('세종관', 'Sejong-gwan', 'Se'),
	다: named('다산관', 'Dasan-gwan', 'Da'),
	이: named('이당관', 'Yidang-gwan', 'Yi'),
	센: named('대양AI센터', 'Daeyang AI Center', 'Sen'),
	동: named('동천관', 'DongChun-Gwan', 'Dong'),
	무: named('무방관', 'Mubang-gwan', 'Mu'),
	학: named('학생회관', 'Students Hall', 'Students Hall'),
	김: named('김원관', 'Gimwon-gwan', 'Gim'),
	호: named('호텔스쿨', 'Hotel School', 'Ho'),
	새: named('새날관', 'Saenal Hall', 'Saenal'),
	우: named('우정당', 'Ujeong Hall', 'Ujeong'),
	박: named('박물관', 'University Museum', 'Museum')
};

const names = Object.entries(BUILDINGS).flatMap(([code, { ko, en, short }]) =>
	[code, ko, en, short[1]].map((name) => ({ code, name }))
).sort((a, b) => b.name.length - a.name.length);

const rooms: Record<string, string> = { 강당: 'Auditorium', 대공연장: 'Grand Theater', 실기실: 'Practice Room' };

/** Both compressed labels ("광B03", "군514(Lab-B)", "학대공연장") and full building names. */
export function building(line: string): Place | null {
	const text = line.trim();
	const found = names.find(({ name }) => text.startsWith(name));
	if (!found) return null;
	const rest = text.slice(found.name.length).trim();
	const room = Object.keys(rooms).find((name) => rooms[name] === rest) ?? rest.replace(/(\d)호$/, '$1');
	if (room && !Object.hasOwn(rooms, room) && !/^B?\d+[-A-Z\d]*(?:\(Lab-[A-Z]\))?$/.test(room)) return null;
	return { code: found.code, room };
}

export const buildingName = (code: string, locale: Locale) => BUILDINGS[code]?.short[locale === 'ko' ? 0 : 1] ?? code;

export function englishPlace(line: string): string {
	const found = building(line);
	return found ? [BUILDINGS[found.code].en, rooms[found.room] ?? found.room].filter(Boolean).join(' ') : line.trim();
}

export function fullPlace(where: string): string {
	return where.split('\n').map((line) => {
		const found = building(line);
		if (!found || !/^[가-힣]/.test(line.trim())) return line.trim();
		return [BUILDINGS[found.code].ko, found.room].filter(Boolean).join(' ');
	}).join('\n');
}

export function shortPlace(line: string): string {
	const found = building(line);
	if (!found) return line.trim();
	const { code, room } = found;
	if (!/^[가-힣]/.test(line.trim())) return [buildingName(code, 'en'), rooms[room] ?? room].filter(Boolean).join(' ');
	return room && room !== '강당' ? code + room : BUILDINGS[code].ko;
}
