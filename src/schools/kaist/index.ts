import exams from './exams.json' with { type: 'json' };
import semesters from '../../lib/core/semesters.json' with { type: 'json' };
import type { School } from '../school.ts';
import { COLOURS } from '../colours.ts';
import { syllabusUrl } from './links.ts';
import { building, fullPlace, shortPlace } from './places.ts';
import { shortDept, shortType } from './short.ts';

const school: School = {
	id: 'kaist',
	logo: '/logos/kaist.png',
	shortName: 'KAIST',
	name: { ko: '한국과학기술원', en: 'KAIST' },
	title: { ko: 'KAIST 시간표', en: 'KAIST timetable' },
	colours: COLOURS.kaist,
	icon: '/favicon.ico',
	semesters,
	periods: { regular: [540, 630, 720, 780, 870, 960, 1050, 1140], short: [540, 660, 780, 900, 1020, 1140] },

	exams,
	graduation: true,
	competition: true,
	history: true,
	otl: true,
	syllabus: syllabusUrl,
	addedByHand: 833,

	exactFirst: false,
	ignoredTitles: ['개별연구', 'Thesis Study(Undergraduate)'],
	types: {
		ko: ['기초필수', '기초선택', '전공필수', '전공선택', '교양필수', '인문사회선택', '공통필수', '자유선택'],
		en: [
			'Basic Required',
			'Basic Elective',
			'Major Required',
			'Major Elective',
			'Mandatory General Courses',
			'Humanities & Social Elective',
			'General Required',
			'Other Elective'
		]
	},
	shortType,
	shortDept,

	fullPlace,
	shortPlace,
	building,

	kaistCodes: true
};

export default school;
