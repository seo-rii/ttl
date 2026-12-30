import exams from './exams.json' with { type: 'json' };
import type { School } from '../school.ts';
import { COLOURS } from '../colours.ts';
import { building, fullPlace, shortPlace } from './places.ts';
import semesters from './semesters.json' with { type: 'json' };
import { shortDept, shortType } from './short.ts';

const school: School = {
	id: 'snu',
	logo: '/logos/snu.png',
	shortName: 'SNU',
	name: { ko: '서울대학교', en: 'Seoul National University' },
	title: { ko: '서울대학교 시간표', en: 'SNU timetable' },
	colours: COLOURS.snu,
	collected: semesters.collected,
	semesters,
	messages: { ko: { SPRING: '1학기', SUMMER: '여름학기', FALL: '2학기', WINTER: '겨울학기' }, en: {} },
	periods: { regular: [540, 660, 750, 840, 930, 1020, 1110], short: [540, 720, 900, 1080] },

	exams,
	graduation: true,
	competition: true,
	history: false,
	otl: false,
	// The syllabus only opens from the registration's own pages, which a link from elsewhere does not get past.

	exactFirst: true,
	ignoredTitles: [],
	types: {
		ko: ['전필', '전선', '교양', '공통', '교직', '일선', '대학원'],
		en: [
			'Requisite Subject for Major',
			'Elective Subject for Major',
			'Subject for Liberal Education',
			'Core Subject for Liberal Education',
			'Subject for Teaching Certification',
			'Elective General Subject',
			'Graduate Courses'
		]
	},
	shortType,
	shortDept,

	fullPlace,
	shortPlace,
	building,
	buildingName: (code, locale) => (locale === 'ko' ? `${code}동` : code),

	kaistCodes: false
};

export default school;
