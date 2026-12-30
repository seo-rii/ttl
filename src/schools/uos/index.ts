import exams from './exams.json' with { type: 'json' };
import type { School } from '../school.ts';
import { COLOURS } from '../colours.ts';
import { building, buildingName, fullPlace, shortPlace } from './places.ts';
import semesters from './semesters.json' with { type: 'json' };
import { shortDept, shortType } from './short.ts';

/** Periods begin on the hour, so these are two of them each, until the evening. */
const periods = [540, 660, 780, 900, 1020, 1080];

const school: School = {
	id: 'uos',
	logo: '/logos/uos.png',
	shortName: '서울시립대',
	name: { ko: '서울시립대학교', en: 'University of Seoul' },
	title: { ko: '서울시립대학교 시간표', en: 'University of Seoul timetable' },
	colours: COLOURS.uos,
	collected: semesters.collected,
	semesters,
	messages: {
		// The lists do not name the teachers.
		ko: { SPRING: '1학기', SUMMER: '여름 계절수업', FALL: '2학기', WINTER: '겨울 계절수업', SEARCH_HINT: '과목명, 코드', NO_PROF: '교수 정보 없음' },
		en: { SEARCH_HINT: 'Title or code', NO_PROF: 'No professor listed' }
	},
	periods: { regular: periods, short: periods },

	exams,
	graduation: true,
	// The list of fall was made before the course registration, so nobody has applied in it.
	competition: false,
	history: false,
	otl: false,

	exactFirst: true,
	// A section for every adviser, without credits, a time or the adviser's name.
	ignoredTitles: ['학업설계상담'],
	types: {
		ko: ['전공필수', '전공선택', '교양필수', '교양선택', '교직', 'ROTC'],
		en: ['Major Required', 'Major Elective', 'General Education Required', 'General Education Elective', 'Teacher Education', 'ROTC']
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
