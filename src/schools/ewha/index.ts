import exams from './exams.json' with { type: 'json' };
import type { School } from '../school.ts';
import { COLOURS } from '../colours.ts';
import { building, buildingName, fullPlace, shortPlace } from './places.ts';
import semesters from './semesters.json' with { type: 'json' };
import { ENGLISH, shortDept, shortType } from './short.ts';

const school: School = {
	id: 'ewha',
	logo: '/logos/ewha.png',
	shortName: '이화여대',
	name: { ko: '이화여자대학교', en: 'Ewha Womans University' },
	title: { ko: '이화여자대학교 시간표', en: 'Ewha Womans University timetable' },
	colours: COLOURS.ewha,
	collected: semesters.collected,
	semesters,
	messages: { ko: { SPRING: '1학기', SUMMER: '여름 계절학기', FALL: '2학기', WINTER: '겨울 계절학기' }, en: {} },
	periods: { regular: [480, 570, 660, 750, 840, 930, 1020, 1110, 1200, 1290], short: [540, 750] },

	exams,
	graduation: true,
	competition: false,
	history: false,
	otl: false,

	exactFirst: true,
	ignoredTitles: [],
	types: { ko: Object.keys(ENGLISH), en: Object.values(ENGLISH) },
	// 전공선택(교직) and 전공선택 are separate choices in the search form.
	isType: (type, chosen) => type === chosen || (type.startsWith(chosen + '(') && type !== '전공선택(교직)'),
	shortType,
	shortDept,

	fullPlace,
	shortPlace,
	building,
	buildingName,
	kaistCodes: false
};

export default school;
