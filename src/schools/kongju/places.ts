import type { Locale } from '../../lib/core/preferences.ts';
import type { Place } from '../school.ts';

const hall = (ko: string, en: string, ...aliases: string[]) => ({ ko, en, aliases });

/** 강의일람표 > 캠퍼스별 강의실 안내, plus department-specific abbreviations. */
export const BUILDINGS: Record<string, ReturnType<typeof hall>> = {
	특문: hall('특수문헌정보관', 'Special Education and Library Science'),
	'1과': hall('제1과학교육관', 'Science Education 1'),
	'2과': hall('제2과학교육관', 'Science Education 2'),
	한민족: hall('세종한민족교육문화센터', 'Sejong Korean Education and Culture Center'),
	교육문화관: hall('백제교육문화관', 'Baekje Education and Culture Hall', '백문', '백제', '문화관'),
	자연: hall('자연과학대학관', 'Natural Sciences', '자언'),
	간호보건예술: hall('간호보건·예술대학관', 'Nursing, Health and Arts', '간보대', '간보관', '간보예', '간보', '간예', '간호예술대', '예술대', '예술'),
	사범2관: hall('사범2관', 'Education 2'),
	학군: hall('학군단', 'ROTC'),
	연구: hall('산학연구관', 'Industry Research'),
	생활미술: hall('생활미술관', 'Applied Arts'),
	주얼리실기관: hall('주얼리실기관', 'Jewelry Studio', '실기관'),
	교양: hall('교양관', 'General Education'),
	사범1관: hall('사범1관', 'Education 1'),
	교정: hall('교육정보관', 'Educational Information'),
	외상관: hall('외국어상업정보관', 'Foreign Languages and Business', '상업관'),
	'체육(신관)': hall('체육관(신관)', 'Singwan Gymnasium'),
	문체관: hall('문화체육관', 'Culture and Sports'),
	음악: hall('음악관', 'Music', '음'),
	무용: hall('무용관', 'Dance'),
	인문: hall('인문사회과학대학관', 'Humanities and Social Sciences'),
	무용실습동: hall('무용실습동', 'Dance Studio', '무용실습'),
	운동장본부석: hall('운동장본부석', 'Stadium Stand'),
	우정: hall('글로벌우정연수관', 'Global Ujeong Training Center', '우정연수관'),
	기초: hall('기초융합실습관', 'Convergence Practice Center'),
	...Object.fromEntries(Array.from({ length: 10 }, (_, i) => [
		(i + 1) + '공', hall('제' + (i + 1) + '공학관', 'Engineering ' + (i + 1), '천' + (i + 1) + '공', (i + 1) + '공학관')
	])),
	금형열처리지원관: hall('금형열처리지원관', 'Mold and Heat Treatment Center'),
	공장동: hall('공장동', 'Workshop'),
	'체육(천안)': hall('체육관(천안)', 'Cheonan Gymnasium'),
	본관: hall('대학본부·도서관', 'Yesan Administration and Library'),
	산업: hall('산업과학관', 'Industrial Sciences'),
	생명: hall('생명과학관', 'Life Sciences', '생명관'),
	'체육(예산)': hall('체육관(예산)', 'Yesan Gymnasium')
};

const names = Object.entries(BUILDINGS).flatMap(([code, { ko, en, aliases }]) =>
	[code, ko, en, ...aliases].map((name) => ({ code, name }))
).sort((a, b) => b.name.length - a.name.length);

export function building(line: string): Place | null {
	const label = line.trim().replace(/(\d)호$/, '$1').replace(/^사범관(210|713)$/, '사범2관$1');
	const match = names.find(({ name }) => label.startsWith(name));
	if (!match) return null;
	const room = label.slice(match.name.length).trim();
	if (room && !/^B?\d+[-~A-Z\d]*$/.test(room)) return null;
	return { code: match.code, room };
}

/** Slashes may leave out the second building, e.g. 산업204/214. */
export function splitRooms(raw: string): string[] {
	const rooms: string[] = [];
	let previous = '';
	const text = raw.replace(/([가-힣])\s+(?=B?\d|본부석|예술|대\d)/g, '$1').replace(/체육\s*\((신관|천안|예산)\)/g, '체육[$1]');
	for (let part of text.split(/[\s(),/]+/)) {
		if (!part || /^(?:-|LMS|사이버|미개설)$/.test(part)) continue;
		part = part.replace(/\[(신관|천안|예산)\]/, '($1)').replace(/^2-(\d{3})호$/, '2공$1');
		if (previous && /^B?\d+호?$/.test(part)) part = previous + part;
		const place = building(part);
		previous = place?.code ?? '';
		rooms.push(place ? place.code + place.room : part);
	}
	return [...new Set(rooms)];
}

export const buildingName = (code: string, locale: Locale) => BUILDINGS[code]?.[locale] ?? code;

export function englishPlace(line: string): string {
	const place = building(line);
	return place ? [buildingName(place.code, 'en'), place.room].filter(Boolean).join(' ') : line.trim();
}

export function fullPlace(where: string): string {
	return where.split('\n').map((line) => {
		const place = building(line);
		if (!place || /^[A-Za-z]/.test(line.trim())) return line.trim();
		return [buildingName(place.code, 'ko'), place.room].filter(Boolean).join(' ');
	}).join('\n');
}

export function shortPlace(line: string): string {
	const place = building(line);
	if (!place || /^[A-Za-z]/.test(line.trim())) return line.trim();
	return place.code + place.room;
}
