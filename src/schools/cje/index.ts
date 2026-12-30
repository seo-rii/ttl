import exams from './exams.json' with { type: 'json' };
import type { School } from '../school.ts';
import { COLOURS } from '../colours.ts';
import { building, fullPlace, shortPlace } from './places.ts';
import semesters from './semesters.json' with { type: 'json' };
import { TYPES } from './short.ts';

// 교시 확인 https://www.cje.ac.kr/web/board/brdDetail.do?menu_cd=000210&num=88101
// 2026-2 실습일정 https://www.cje.ac.kr/web/board/brdDetail.do?menu_cd=000210&num=95297
const periods = Array.from({ length: 11 }, (_, i) => (9 + i) * 60 + 10);
const school: School = {
	id: 'cje',
	logo: '/logos/cje.png',
	shortName: '청주교대',
	name: { ko: '청주교육대학교', en: 'Cheongju National University of Education' },
	title: { ko: '청주교육대학교 시간표', en: 'CJE timetable' },
	colours: COLOURS.cje,
	collected: semesters.collected,
	semesters,
	messages: { ko: { SPRING: '1학기', FALL: '2학기' }, en: {} },
	periods: { regular: periods, short: periods },
	exams,
	graduation: true,
	competition: false,
	history: false,
	otl: false,
	exactFirst: false,
	ignoredTitles: [],
	types: { ko: Object.keys(TYPES), en: Object.values(TYPES) },
	shortType: (name) => name.replace('심화과정', '심화'),
	shortDept: (name) => name.replace(/교육과$/, '').replace(/ Education$/, '') || name,
	fullPlace,
	shortPlace,
	building,
	kaistCodes: false
};

export default school;
