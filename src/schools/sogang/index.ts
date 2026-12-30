import exams from './exams.json' with { type: 'json' };
import type { School } from '../school.ts';
import { COLOURS } from '../colours.ts';
import { building, buildingName, fullPlace, shortPlace } from './places.ts';
import semesters from './semesters.json' with { type: 'json' };
import { shortDept, shortType } from './short.ts';

/** Classes last 75 minutes, or two of these with the break between them. */
const periods = [540, 630, 720, 810, 900, 990, 1080, 1170, 1260];

/** Both ends of "1-4학년" or "1st–4th year", and the only year of "2학년". */
const yearsIn = (type: string) => (type.match(/\d/g) ?? []).map(Number);

const school: School = {
	id: 'sogang',
	logo: '/logos/sogang.png',
	shortName: '서강대',
	name: { ko: '서강대학교', en: 'Sogang University' },
	title: { ko: '서강대학교 시간표', en: 'Sogang University timetable' },
	colours: COLOURS.sogang,
	collected: semesters.collected,
	semesters,
	messages: {
		ko: { SPRING: '1학기', SUMMER: '하계학기', FALL: '2학기', WINTER: '동계학기', TYPE: '학년', ALL_TYPES: '모든 학년' },
		en: { TYPE: 'Year', ALL_TYPES: 'All years' }
	},
	// In the short terms nearly all classes are from 9:00 to 11:45 or from 13:00 to 15:45.
	periods: { regular: periods, short: [540, 720, 780, 960] },

	exams,
	graduation: true,
	competition: false,
	history: false,
	otl: false,

	exactFirst: false,
	ignoredTitles: [],
	// The course list does not say whether a course is required, only the years that it is recommended for.
	types: { ko: ['1학년', '2학년', '3학년', '4학년'], en: ['1st year', '2nd year', '3rd year', '4th year'] },
	isType(type, chosen) {
		const [first, last = first] = yearsIn(type), [year] = yearsIn(chosen);
		return first <= year && year <= last;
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
