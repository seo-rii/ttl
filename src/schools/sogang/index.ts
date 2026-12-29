import type { School } from '../school.ts';
import { COLOURS } from '../colours.ts';
import { building, buildingName, fullPlace, shortPlace } from './places.ts';
import semesters from './semesters.json' with { type: 'json' };
import { shortDept, shortType } from './short.ts';

/** Classes last 75 minutes, or two of these with the break between them. */
const periods = [540, 630, 720, 810, 900, 990, 1080, 1170, 1260];

const school: School = {
	id: 'sogang',
	logo: 'sogang/',
	shortName: '서강대',
	name: { ko: '서강대학교', en: 'Sogang University' },
	title: { ko: '서강대학교 시간표 · sogang/TTL', en: 'Sogang University timetable · sogang/TTL' },
	colours: COLOURS.sogang,
	semesters,
	messages: {
		ko: { SPRING: '1학기', SUMMER: '하계학기', FALL: '2학기', WINTER: '동계학기', TYPE: '학년', ALL_TYPES: '모든 학년' },
		en: { TYPE: 'Year', ALL_TYPES: 'All years' }
	},
	// The hours of the short terms are not known and taken to be the same.
	periods: { regular: periods, short: periods },

	exams: false,
	graduation: false,
	competition: false,
	history: false,
	otl: false,

	exactFirst: false,
	ignoredTitles: [],
	// The course list does not say whether a course is required, only the years that it is recommended for.
	types: {
		ko: ['1학년', '2학년', '3학년', '4학년', '1-2학년', '1-3학년', '1-4학년', '2-3학년', '2-4학년', '3-4학년'],
		en: ['1st year', '2nd year', '3rd year', '4th year', '1st–2nd year', '1st–3rd year', '1st–4th year', '2nd–3rd year', '2nd–4th year', '3rd–4th year']
	},
	creditsByType: false,
	shortType,
	shortDept,

	fullPlace,
	shortPlace,
	building,
	buildingName,

	kaistCodes: false
};

export default school;
