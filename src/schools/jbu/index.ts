import exams from './exams.json' with { type: 'json' };
import type { School } from '../school.ts';
import { COLOURS } from '../colours.ts';
import { building, fullPlace, shortPlace } from './places.ts';
import semesters from './semesters.json' with { type: 'json' };
import { TYPES, shortDept } from './short.ts';

const periods = Array.from({ length: 14 }, (_, i) => (9 + i) * 60 + 10);
const school: School = {
	id: 'jbu',
	logo: '/logos/jbu.png',
	shortName: '중부대',
	name: { ko: '중부대학교', en: 'Joongbu University' },
	title: { ko: '중부대학교 시간표', en: 'Joongbu University timetable' },
	colours: COLOURS.jbu,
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
	shortDept,
	fullPlace,
	shortPlace,
	building,
	kaistCodes: false
};

export default school;
