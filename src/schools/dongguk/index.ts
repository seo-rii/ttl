import exams from './exams.json' with { type: 'json' };
import type { School } from '../school.ts';
import { COLOURS } from '../colours.ts';
import { building, buildingName, fullPlace, shortPlace } from './places.ts';
import semesters from './semesters.json' with { type: 'json' };
import { shortDept, shortType } from './short.ts';

/** Most classes take an hour and a half from 9:00 on. Those of an evening begin at 18:00 or 18:50. */
const periods = [540, 630, 720, 810, 900, 990, 1080, 1130, 1180];

const school: School = {
	id: 'dongguk',
	logo: '/logos/dongguk.png',
	shortName: 'Dongguk',
	name: { ko: '동국대학교', en: 'Dongguk University' },
	title: { ko: '동국대학교 시간표', en: 'Dongguk University timetable' },
	colours: COLOURS.dongguk,
	collected: semesters.collected,
	semesters,
	// The list has how many are enrolled, not how many applied.
	messages: {
		ko: { SPRING: '1학기', SUMMER: '여름학기', FALL: '2학기', WINTER: '겨울학기', APPLIED: '수강', APPLIED_SEATS: '수강/정원', COMPETITIVE: '충원율' },
		en: { APPLIED: 'Enrolled', APPLIED_SEATS: 'Enrolled/Seats', COMPETITIVE: 'Filled' }
	},
	// In the short terms most classes take three hours, from 10:00 or 14:00.
	periods: { regular: periods, short: [600, 660, 780, 840, 960] },

	exams,
	graduation: true,
	competition: true,
	history: false,
	otl: false,

	exactFirst: true,
	ignoredTitles: [],
	types: {
		ko: ['전공', '전공필수', '전공선택', '학문기초', '공통교양', '일반교양', '대학전공기초', '교직', '군사학', '나노디그리', '평생교육'],
		en: ['Major', 'Major Required', 'Major Elective', 'Academic Basics', 'Common Liberal Arts', 'General Liberal Arts', 'College Major Basics', 'Education', 'Military Science', 'Nano Degree', 'Lifelong Education']
	},
	shortType,
	shortDept,

	fullPlace,
	shortPlace,
	building,
	buildingName,

	kaistCodes: false
};

export default school;
