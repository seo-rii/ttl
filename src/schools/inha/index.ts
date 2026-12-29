import type { School } from '../school.ts';
import { COLOURS } from '../colours.ts';
import { building, buildingName, fullPlace, shortPlace } from './places.ts';
import semesters from './semesters.json' with { type: 'json' };
import { shortDept, shortType } from './short.ts';

/** Most classes take three periods of half an hour from 9:00 on. */
const periods = [540, 630, 720, 810, 900, 990, 1080, 1170, 1260];

const school: School = {
	id: 'inha',
	logo: 'inha/',
	shortName: 'Inha',
	name: { ko: '인하대학교', en: 'Inha University' },
	title: { ko: '인하대학교 시간표 · inha/TTL', en: 'Inha University timetable · inha/TTL' },
	colours: COLOURS.inha,
	collected: semesters.collected,
	semesters,
	messages: { ko: { SPRING: '1학기', SUMMER: '여름학기', FALL: '2학기', WINTER: '겨울학기' }, en: {} },
	// The hours of the short terms are not known and taken to be the same.
	periods: { regular: periods, short: periods },

	exams: false,
	graduation: true,
	competition: false,
	history: false,
	otl: false,

	exactFirst: true,
	ignoredTitles: [],
	types: {
		ko: ['전공필수', '전공선택', '전공기초', '교양필수', '교양선택', '교직과정', '일반선택'],
		en: ['Major-Required', 'Major-Elective', 'Major-Foundation', 'General Education-Required', 'General Education-Elective', 'Teacher Certificate Program', 'Free Elective']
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
