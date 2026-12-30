import exams from './exams.json' with { type: 'json' };
import type { School } from '../school.ts';
import { COLOURS } from '../colours.ts';
import { building, fullPlace, shortPlace } from './places.ts';
import semesters from './semesters.json' with { type: 'json' };
import { TYPES } from './short.ts';

const periods = Array.from({ length: 9 }, (_, i) => (9 + i) * 60 + 10);
const school: School = {
	id: 'cnue',
	logo: '/logos/cnue.png',
	shortName: '춘천교대',
	name: { ko: '춘천교육대학교', en: 'Chuncheon National University of Education' },
	title: { ko: '춘천교육대학교 시간표', en: 'CNUE timetable' },
	colours: COLOURS.cnue,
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
	shortType: (type) => type,
	shortDept: (name) => name.replace(/교육과$/, '').replace(/ Education$/, '') || name,
	fullPlace,
	shortPlace,
	building,
	kaistCodes: false
};

export default school;
