import exams from './exams.json' with { type: 'json' };
import type { School } from '../school.ts';
import { COLOURS } from '../colours.ts';
import { building, fullPlace, shortPlace } from './places.ts';
import semesters from './semesters.json' with { type: 'json' };
import { TYPES } from './short.ts';

// The fifth period starts after lunch at 13:30.
const periods = Array.from({ length: 8 }, (_, i) => (9 + i) * 60 + (i >= 4 ? 30 : 0));
const school: School = {
	id: 'snue',
	logo: '/logos/snue.png',
	shortName: '서울교대',
	name: { ko: '서울교육대학교', en: 'Seoul National University of Education' },
	title: { ko: '서울교육대학교 시간표', en: 'SNUE timetable' },
	colours: COLOURS.snue,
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
	shortType: (type) => type === '심화자유선택' ? '심자' : type,
	shortDept: (name) => name.replace(/교육과$/, '').replace(/ Education$/, '') || name,
	fullPlace,
	shortPlace,
	building,
	kaistCodes: false
};

export default school;
