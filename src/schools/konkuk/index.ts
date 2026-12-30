import exams from './exams.json' with { type: 'json' };
import type { School } from '../school.ts';
import { COLOURS } from '../colours.ts';
import { building, buildingName, fullPlace, shortPlace } from './places.ts';
import semesters from './semesters.json' with { type: 'json' };
import { shortDept, shortType } from './short.ts';

/** What the course search calls the terms. */
const TERMS: Record<number, string> = { 1: 'B01011', 2: 'B01014', 3: 'B01012', 4: 'B01015' };

const school: School = {
	id: 'konkuk',
	logo: '/logos/konkuk.png',
	shortName: '건국대',
	name: { ko: '건국대학교', en: 'Konkuk University' },
	title: { ko: '건국대학교 시간표', en: 'Konkuk University timetable' },
	colours: COLOURS.konkuk,
	collected: semesters.collected,
	semesters,
	messages: { ko: { SPRING: '1학기', SUMMER: '하계 계절학기', FALL: '2학기', WINTER: '동계 계절학기' }, en: {} },
	// Most classes take three periods of half an hour from 9:00 on, and those in the evening two of 45 minutes from 18:15 on.
	// In the short terms nearly all are from 10:00 to 13:00 or from 14:00 to 17:00.
	periods: { regular: [540, 630, 720, 810, 900, 990, 1095, 1185], short: [600, 780, 840] },

	exams,
	graduation: true,
	competition: false,
	history: false,
	otl: false,
	syllabus: ({ group }, _, { year, term }) =>
		`https://sugang.konkuk.ac.kr/sugang/search?attribute=lectPlan&pYear=${year}&pTerm=${TERMS[term]}&pSbjtId=${group}`,

	exactFirst: true,
	ignoredTitles: [],
	types: {
		ko: ['전공기초', '전공필수', '전공선택', '기초교양', '심화교양', '기반교양', '지정교양', '교직', '일반선택'],
		en: [
			'Major Basic', 'Major Compulsory', 'Major Elective', 'Basic General Education', 'Advanced General Education',
			'Fundamental General Education', 'Major General', 'Teacher Training', 'General Elective'
		]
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
