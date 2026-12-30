import exams from './exams.json' with { type: 'json' };
import type { School } from '../school.ts';
import { COLOURS } from '../colours.ts';
import { building, fullPlace, shortPlace } from './places.ts';
import semesters from './semesters.json' with { type: 'json' };
import { shortDept, shortType } from './short.ts';

const school: School = {
	id: 'gist',
	logo: '/logos/gist.png',
	shortName: 'GIST',
	name: { ko: '광주과학기술원', en: 'Gwangju Institute of Science and Technology' },
	title: { ko: 'GIST 시간표', en: 'GIST timetable' },
	colours: COLOURS.gist,
	collected: semesters.collected,
	semesters,
	messages: { ko: { SPRING: '1학기', SUMMER: '여름학기', FALL: '2학기', WINTER: '겨울학기' }, en: {} },
	// Only the fall catalog is known, whose classes last 90 minutes. The short terms are taken to be the same.
	periods: { regular: [540, 630, 720, 780, 870, 960, 1050, 1140], short: [540, 630, 720, 780, 870, 960, 1050, 1140] },

	exams,
	graduation: true,
	competition: true,
	history: false,
	otl: false,

	exactFirst: false,
	ignoredTitles: [],
	types: {
		ko: ['교양필수', '교양선택', '기초필수', '기초선택', '전공필수', '전공선택', '자유선택', '연구', '대학원'],
		en: ['General Required', 'General Elective', 'Basic Required', 'Basic Elective', 'Major Required', 'Major Elective', 'Free Elective', 'Research', 'Graduate']
	},
	shortType,
	shortDept,

	fullPlace,
	shortPlace,
	building,

	kaistCodes: false
};

export default school;
