import exams from './exams.json' with { type: 'json' };
import type { School } from '../school.ts';
import { COLOURS } from '../colours.ts';
import { building, buildingName, fullPlace, shortPlace } from './places.ts';
import semesters from './semesters.json' with { type: 'json' };
import { shortDept, shortType } from './short.ts';

const school: School = {
	id: 'unist',
	logo: '/logos/unist.png',
	shortName: 'UNIST',
	name: { ko: '울산과학기술원', en: 'Ulsan National Institute of Science and Technology' },
	title: { ko: 'UNIST 시간표', en: 'UNIST timetable' },
	colours: COLOURS.unist,
	collected: semesters.collected,
	semesters,
	messages: { ko: { SPRING: '1학기', FALL: '2학기', SUMMER: '여름학기', WINTER: '겨울학기' }, en: {} },
	periods: { regular: [540, 630, 780, 870, 960, 1050, 1170], short: [540, 780] },

	exams,
	graduation: true,
	competition: false,
	history: false,
	otl: false,

	exactFirst: false,
	ignoredTitles: [],
	// The public list gives the offering department, not the student's curriculum classification.
	types: { ko: ['기초', '교양', '전공'], en: ['Foundation', 'Liberal Arts', 'Major'] },
	shortType,
	shortDept,
	fullPlace,
	shortPlace,
	building,
	buildingName,
	kaistCodes: false
};

export default school;
