import exams from './exams.json' with { type: 'json' };
import type { School } from '../school.ts';
import { COLOURS } from '../colours.ts';
import { building, buildingName, fullPlace, shortPlace } from './places.ts';
import semesters from './semesters.json' with { type: 'json' };
import { shortDept, shortType, TYPES } from './short.ts';

const school: School = {
	id: 'postech',
	logo: '/logos/postech.png',
	shortName: 'POSTECH',
	name: { ko: '포항공과대학교', en: 'Pohang University of Science and Technology' },
	title: { ko: '포항공과대학교 시간표', en: 'POSTECH timetable' },
	colours: COLOURS.postech,
	collected: semesters.collected,
	semesters,
	messages: { ko: { SPRING: '1학기', SUMMER: '여름학기', FALL: '2학기', WINTER: '겨울학기' }, en: {} },
	// Most classes start every 90 minutes. In winter, they usually meet daily in two-hour blocks.
	periods: { regular: [480, 570, 660, 750, 840, 930, 1020, 1110, 1140, 1200], short: [540, 600, 780, 900] },

	exams,
	graduation: true,
	competition: false,
	history: false,
	otl: false,
	syllabus: ({ kcode }, _, { locale }) => kcode && /^\d+$/.test(kcode)
		? 'https://plms.postech.ac.kr/local/ubion/course/syllabusV.php?id=' + kcode + '&lang=' + locale
		: undefined,

	exactFirst: false,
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
