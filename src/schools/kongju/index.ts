import exams from './exams.json' with { type: 'json' };
import type { School } from '../school.ts';
import { COLOURS } from '../colours.ts';
import { building, buildingName, fullPlace, shortPlace } from './places.ts';
import semesters from './semesters.json' with { type: 'json' };
import { shortDept, shortType, TYPES } from './short.ts';

const school: School = {
	id: 'kongju',
	logo: '/logos/kongju.png',
	shortName: '공주대',
	name: { ko: '국립공주대학교', en: 'Kongju National University' },
	title: { ko: '국립공주대학교 시간표', en: 'Kongju National University timetable' },
	colours: COLOURS.kongju,
	collected: semesters.collected,
	semesters,
	messages: { ko: { SPRING: '1학기', FALL: '2학기' }, en: {} },
	periods: { regular: [480, 540, 600, 660, 720, 780, 840, 900, 960, 1020, 1080, 1130, 1180, 1230, 1280], short: [540, 780, 960] },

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
