import exams from './exams.json' with { type: 'json' };
import type { School } from '../school.ts';
import { COLOURS } from '../colours.ts';
import { building, buildingName, fullPlace, shortPlace } from './places.ts';
import semesters from './semesters.json' with { type: 'json' };
import { shortDept, shortType, TYPES } from './short.ts';

const school: School = {
	id: 'sejong',
	logo: '/logos/sejong.png',
	shortName: '세종대',
	name: { ko: '세종대학교', en: 'Sejong University' },
	title: { ko: '세종대학교 시간표', en: 'Sejong University timetable' },
	colours: COLOURS.sejong,
	collected: semesters.collected,
	semesters,
	messages: { ko: { SPRING: '1학기', SUMMER: '하계 계절학기', FALL: '2학기', WINTER: '동계 계절학기' }, en: {} },
	periods: { regular: [540, 630, 720, 810, 900, 990, 1080, 1170, 1260], short: [540, 780, 960] },

	exams,
	graduation: true,
	competition: false,
	history: false,
	otl: false,

	exactFirst: true,
	ignoredTitles: [],
	types: TYPES,
	shortType,
	shortDept,

	fullPlace,
	shortPlace,
	building,
	buildingName,

	kaistCodes: false
};

export default school;
