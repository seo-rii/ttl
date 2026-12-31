import exams from './exams.json' with { type: 'json' };
import type { School } from '../school.ts';
import { COLOURS } from '../colours.ts';
import { building, buildingName, fullPlace, shortPlace } from './places.ts';
import semesters from './semesters.json' with { type: 'json' };
import { ENGLISH, shortDept, shortType } from './short.ts';

// Period 0 starts at 08:00. classPeriods also adds -1 (07:00) in terms that use it.
// https://www.yonsei.ac.kr/bbs/sc/58/1013898/download.do#page=64
const periods = Array.from({ length: 16 }, (_, period) => (8 + period) * 60);

const school: School = {
	id: 'yonsei',
	logo: '/logos/yonsei.png',
	shortName: 'Yonsei',
	name: { ko: '연세대학교', en: 'Yonsei University' },
	title: { ko: '연세대학교 시간표', en: 'Yonsei University timetable' },
	colours: COLOURS.yonsei,
	collected: semesters.collected,
	semesters,
	messages: { ko: { SPRING: '1학기', SUMMER: '여름계절제', FALL: '2학기', WINTER: '겨울계절제' }, en: {} },
	periods: { regular: periods, short: periods },

	exams,
	graduation: true,
	competition: false,
	history: false,
	otl: false,

	exactFirst: true,
	ignoredTitles: [],
	types: { ko: Object.keys(ENGLISH), en: Object.values(ENGLISH) },
	isType: (value, chosen) => value === chosen || value.startsWith(chosen + '(') || value.startsWith(chosen + ' ('),
	shortType,
	shortDept,

	fullPlace,
	shortPlace,
	building,
	buildingName,
	kaistCodes: false
};

export default school;
