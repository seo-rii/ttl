import exams from './exams.json' with { type: 'json' };
import type { School } from '../school.ts';
import { COLOURS } from '../colours.ts';
import { building, fullPlace, shortPlace } from './places.ts';
import semesters from './semesters.json' with { type: 'json' };
import { shortDept, shortType } from './short.ts';

/** Most classes take 75 minutes, every hour and a half from 9:00 on. */
const periods = [540, 630, 720, 810, 900, 990, 1080, 1170, 1260];

const school: School = {
	id: 'pusan',
	logo: '/logos/pusan.png',
	shortName: 'PNU',
	name: { ko: '부산대학교', en: 'Pusan National University' },
	title: { ko: '부산대학교 시간표', en: 'Pusan National University timetable' },
	colours: COLOURS.pusan,
	collected: semesters.collected,
	semesters,
	messages: { ko: { SPRING: '1학기', SUMMER: '여름계절수업', FALL: '2학기', WINTER: '겨울계절수업' }, en: {} },
	// In the short terms most classes take three hours, on four days a week.
	periods: { regular: periods, short: [540, 600, 720, 780, 840, 900, 960, 1020] },

	exams,
	graduation: true,
	competition: false,
	history: false,
	otl: false,

	exactFirst: true,
	ignoredTitles: [],
	types: {
		ko: ['전공필수', '전공선택', '전공기초', '효원핵심교양', '효원균형교양', '효원창의교양', '일반선택', '교직과목'],
		en: [
			'Required Major Course', 'Elective Major Course', 'Basic Major Course', 'Hyowon Core Liberal Arts', 'Hyowon Balanced Liberal Arts',
			'Hyowon Creative Liberal Arts', 'General Elective Course', 'Teaching Profession Course'
		]
	},
	shortType,
	shortDept,

	fullPlace,
	shortPlace,
	building,

	kaistCodes: false
};

export default school;
