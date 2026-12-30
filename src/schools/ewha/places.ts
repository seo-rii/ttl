import type { Locale } from '../../lib/core/preferences.ts';
import type { Place } from '../school.ts';

/**
 * Codes before room numbers, from the 2026 course registration guide (교내 건물 및 강의실 약어, p. 14).
 * https://www.ewha.ac.kr/ewha/news/notice.do?articleNo=356110&attachNo=342711&mode=download
 */
export const BUILDINGS: Record<string, { ko: string; en: string; short: string }> = {
	경영: { ko: '이화·신세계관', en: 'Ewha-Shinsegae Building', short: 'SHINSEGAE' },
	공학A: { ko: '아산공학관', en: 'Asan Engineering Building', short: 'ENG A' },
	공학B: { ko: '신공학관', en: 'New Engineering Building', short: 'ENG B' },
	교A: { ko: '교육관 A동', en: 'Education Building A', short: 'EDU-A' },
	교B: { ko: '교육관 B동', en: 'Education Building B', short: 'EDU-B' },
	교문: { ko: '이화·삼성교육문화관', en: 'Ewha-Samsung Education Culture Building', short: 'S-EDU' },
	교회: { ko: '대학교회', en: 'Ewha Womans University Church', short: 'CHURCH' },
	국: { ko: '국제교육관', en: 'International Education Building', short: 'I-EDU' },
	대: { ko: '대학원관', en: 'Case Hall', short: 'GRAD' },
	동창: { ko: '동창회기념관', en: 'Alumnae Building', short: 'Alumnae' },
	법: { ko: '법학관', en: 'Law Building', short: 'LAW' },
	생활: { ko: '생활환경관', en: 'Human Ecology Building', short: 'ECOL' },
	약A: { ko: '약학관 A동', en: 'Pharmaceutical Science Building A', short: 'PHM-A' },
	약B: { ko: '약학관 B동', en: 'Pharmaceutical Science Building B', short: 'PHM-B' },
	연구: { ko: '연구협력관', en: 'Research Cooperation Building', short: 'RESEARCH' },
	음: { ko: '음악관', en: 'Music Building', short: 'MUSIC' },
	인: { ko: '인문관', en: 'Humanities Building', short: 'HUM' },
	정보: { ko: '이화·SK텔레콤관', en: 'Ewha-SK Telecom Building', short: 'SK' },
	조형A: { ko: '조형예술관 A동', en: 'Arts & Design Building A', short: 'ART-A' },
	조형B: { ko: '조형예술관 B동', en: 'Arts & Design Building B', short: 'ART-B' },
	조형C: { ko: '조형예술관 C동', en: 'Arts & Design Building C', short: 'ART-C' },
	종A: { ko: '종합과학관 A동', en: 'Science Building A', short: 'SCI-A' },
	종B: { ko: '종합과학관 B동', en: 'Science Building B', short: 'SCI-B' },
	종C: { ko: '종합과학관 C동', en: 'Science Building C', short: 'SCI-C' },
	종D: { ko: '종합과학관 현대자동차동', en: 'Science Building D', short: 'SCI-D' },
	체A: { ko: '체육관 A동', en: 'Physical Education Building A', short: 'PHY-A' },
	체B: { ko: '체육관 B동', en: 'Physical Education Building B', short: 'PHY-B' },
	체C: { ko: '체육관 C동', en: 'Physical Education Building C', short: 'PHY-C' },
	캠: { ko: '이화캠퍼스복합단지', en: 'Ewha Campus Complex', short: 'ECC' },
	포: { ko: '이화·포스코관', en: 'Ewha-POSCO Building', short: 'POSCO' },
	학: { ko: '학관', en: 'Hak-gwan', short: 'HAK' },
	학군: { ko: 'ROTC관', en: 'ROTC Building', short: 'ROTC' },
	헬: { ko: '헬렌관', en: 'Helen Hall', short: 'HELEN' },
	선: { ko: '진선미관', en: 'Jinseonmi-gwan', short: 'Jinseonmi' },
	알프스: { ko: '이화·알프스관', en: 'Ewha-ALPS Building', short: 'ALPS' },
	산학: { ko: '산학협력관', en: 'University-Industry Cooperation Building', short: 'UIC' },
	본관: { ko: '본관', en: 'Pfeiffer Hall', short: 'MAIN' },
	도서관: { ko: '100주년기념중앙도서관', en: 'Ewha Centennial Library', short: 'Library' },
	대강당: { ko: '대강당', en: 'Welch-Ryang Auditorium', short: 'Auditorium' },
	학생문화관: { ko: '학생문화관', en: 'Student Union', short: 'Student Union' },
	운동장: { ko: '운동장', en: 'Athletic Field', short: 'Field' },
	테니스장: { ko: '테니스장', en: 'Tennis Courts', short: 'Tennis' }
};

const HALLS: Record<string, string> = {
	공대강당: '공학A', 국악연주홀: '음', 국악합주실: '음', 국악관현악실: '음', 관현악실: '음', '컴.음': '음', '디.피': '음'
};

const names = Object.entries(BUILDINGS).flatMap(([code, { ko, en, short }]) =>
	[ko, ko.replace('·', ''), en, short, code].map((name) => ({ code, name }))).sort((a, b) => b.name.length - a.name.length);

/** 학B115 is a basement, 교B115 is in wing B, and 교BB115 is in its basement. */
export function building(line: string): Place | null {
	const text = line.trim().replace(/\s+\([^()]+\)$/, '');
	if (Object.hasOwn(HALLS, text)) return { code: HALLS[text], room: text };
	for (const { code, name } of names) {
		if (!text.startsWith(name)) continue;
		const room = text.slice(name.length).trim().replace(/호$/, '');
		if (!room || /^(?:B?\d{2,4}(?:-?[A-Z\d])?(?:\(ST-\d+\))?|H[IVⅠ-Ⅴ]+)$/.test(room)) return { code, room };
	}
	return null;
}

export const buildingName = (code: string, locale: Locale) => locale === 'en' ? BUILDINGS[code]?.short ?? code : code;

/** The original codes remain visible even in the English schedule. */
export const shortPlace = (line: string): string => {
	const place = building(line);
	if (!place) return line.trim();
	return Object.hasOwn(HALLS, place.room) ? place.room : place.code + place.room;
};

export function namedPlace(line: string, locale: Locale): string {
	const place = building(line);
	if (!place) return line.trim();
	const label = shortPlace(line);
	const name = BUILDINGS[place.code][locale];
	return name === label ? label : `${label} (${name})`;
}

export const fullPlace = (where: string) => where.split('\n').map((line) => / \([^()]+\)$/.test(line) ? line : namedPlace(line, 'ko')).join('\n');
