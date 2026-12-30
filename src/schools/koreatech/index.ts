import exams from './exams.json' with { type: 'json' };
import type { School } from '../school.ts';
import { COLOURS } from '../colours.ts';
import { building, buildingName, fullPlace, shortPlace } from './places.ts';
import { shortDept, shortType, TYPES } from './short.ts';
import semesters from './semesters.json' with { type: 'json' };

const school: School = {
	id: 'koreatech',
	logo: '/logos/koreatech.png',
	shortName: '한기대',
	name: { ko: '한국기술교육대학교', en: 'Korea University of Technology and Education' },
	title: { ko: '한국기술교육대학교 시간표', en: 'KOREATECH timetable' },
	colours: COLOURS.koreatech,
	collected: semesters.collected,
	semesters,
	messages: { ko: { SPRING: '1학기', FALL: '2학기' }, en: {} },
	periods: { regular: Array.from({ length: 14 }, (_, i) => 540 + i * 60), short: [540, 780, 960] },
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
