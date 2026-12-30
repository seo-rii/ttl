import exams from './exams.json' with { type: 'json' };
import type { School } from '../school.ts';
import { COLOURS } from '../colours.ts';
import { building, fullPlace, shortPlace } from './places.ts';
import semesters from './semesters.json' with { type: 'json' };
import { TYPES } from './short.ts';

const periods = Array.from({ length: 9 }, (_, i) => (9 + i) * 60);
const school: School = {
	id: 'bnue',
	logo: '/logos/bnue.png',
	shortName: '부산교대',
	name: { ko: '부산교육대학교', en: 'Busan National University of Education' },
	title: { ko: '부산교육대학교 시간표', en: 'BNUE timetable' },
	colours: COLOURS.bnue,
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
	shortType: (type) => type.replace('교직인성및전문성개발역량', '교직인성').replace(/역량$/, ''),
	shortDept: (name) => name.replace(/교육과$/, '').replace(/ Education$/, '') || name,
	fullPlace,
	shortPlace,
	building,
	kaistCodes: false
};

export default school;
