import exams from './exams.json' with { type: 'json' };
import type { School } from '../school.ts';
import { COLOURS } from '../colours.ts';
import { building, buildingName, fullPlace, shortPlace } from './places.ts';
import semesters from './semesters.json' with { type: 'json' };
import { shortDept, shortType } from './short.ts';
import { syllabus } from './links.ts';

/** Six periods of 75 minutes, and four of 50 minutes in the evening. */
const periods = [540, 630, 720, 810, 900, 990, 1080, 1140, 1200, 1260];

const school: School = {
	id: 'korea',
	logo: '/logos/korea.png',
	shortName: 'KU',
	name: { ko: '고려대학교', en: 'Korea University' },
	title: { ko: '고려대학교 시간표', en: 'Korea University timetable' },
	colours: COLOURS.korea,
	collected: semesters.collected,
	semesters,
	messages: { ko: { SPRING: '1학기', SUMMER: '여름계절수업', FALL: '2학기', WINTER: '겨울계절수업' }, en: {} },
	// The seasonal classes have eight periods of 50 minutes.
	periods: { regular: periods, short: [540, 600, 660, 720, 780, 840, 900, 960] },

	exams,
	graduation: true,
	competition: false,
	history: false,
	otl: false,
	syllabus,

	exactFirst: true,
	ignoredTitles: [],
	types: {
		ko: ['전공필수', '전공선택', '학문의기초', '학부공통', '교양', '교직', '군사학'],
		en: ['Major Required', 'Major Elective', 'Academic Foundations', 'Undergraduate Common', 'General Studies', 'Teacher Education', 'Military Studies']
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
