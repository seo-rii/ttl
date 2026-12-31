/**
 * Saves the catalogs of Korea University's Seoul campus from its public course search, without signing in:
 * `node crawler/korea.ts 2026_3 [folder]`. The answers are kept in the folder, and read from there if they are in it.
 * The search only covers undergraduate courses. A term in which few courses have a time yet is left out.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Locale } from '../src/lib/core/preferences.ts';
import { parseTermKey } from '../src/lib/core/terms.ts';
import type { Catalog, Lecture, TimeSlot } from '../src/lib/core/types.ts';
import { building } from '../src/schools/korea/places.ts';
import { TERMS } from '../src/schools/korea/links.ts';
import { request } from './retry.ts';
import { addTerms } from './semesters.ts';
import { fillSyllabi, planLimit } from './syllabus-exams.ts';

const SITE = 'https://sugang.korea.ac.kr';
const SEOUL = '1';
/** Majors and academic foundations are searched by department, unless the answer has all of them. */
const DIVISIONS = ['00', '24', '01', '30', '41', '71'];
const BY_DEPARTMENT = ['00', '24'];

/** What is kept of a section. The professors' staff numbers and the notes, some with phone numbers, are not. */
const FIELDS = ['COUR_CD', 'COUR_CLS', 'COUR_NM', 'PROF_NM', 'CREDIT', 'ISU_NM', 'DEPARTMENT', 'TIME_ROOM'] as const;
export type Row = Record<(typeof FIELDS)[number], string> & { DEPT_CD?: string };

interface Option { DIV: string; CD: string; UP_CD: string; COUR_DIV: string; CAMP: string }

async function download(term: string, locale: Locale): Promise<Row[]> {
	const { year, term: part } = parseTermKey(term);
	const headers: Record<string, string> = { 'user-agent': 'course-catalog-script' };
	if (locale === 'en') {
		// The language is kept with the session.
		const cookies: string[] = [];
		for (const path of ['/', '/d/c/langChange?lang=en']) {
			const response = await request(path, SITE + path, { headers });
			cookies.push(...response.headers.getSetCookie().map((entry) => entry.split(';')[0]));
			headers.cookie = cookies.join('; ');
			await response.arrayBuffer();
		}
	}
	const post = async (path: string, data: Record<string, string>) => {
		await new Promise((resolve) => setTimeout(resolve, 600));
		const response = await request(path, SITE + path, { method: 'POST', headers, body: new URLSearchParams(data) });
		const answer = await response.json() as { code: string; message?: string; rows: unknown };
		if (answer.code !== '200') throw new Error(`${path}: ${answer.code} ${answer.message}`);
		return answer.rows;
	};
	const asked = { pYear: String(year), pTerm: TERMS[part] };
	const search = (division: string, college = '', department = '') => post('/d/v/lectHakbu', {
		...asked, strYear: asked.pYear, strTerm: asked.pTerm, pCampus: SEOUL, pGradCd: '0136', pCourDiv: division, pCol: college, pDept: department,
		pCredit: '', pDay: '', pStartTime: '', pEndTime: '', pProf: '', pCourCd: '', pCourNm: ''
	}) as Promise<Row[]>;
	const { allCombos } = await post('/d/v/combo', { ...asked, pKey: '', device: 'WW' }) as { allCombos: Option[] };
	const options = (kind: string, division: string) =>
		allCombos.filter(({ DIV, CAMP, COUR_DIV }) => DIV === kind && CAMP === SEOUL && COUR_DIV.split('^').includes(division));

	const found = new Map<string, Row>();
	const keep = (rows: Row[]) => {
		for (const row of rows) {
			const kept = Object.fromEntries(FIELDS.map((field) => [field, row[field] ?? ''])) as Row;
			// The syllabus needs the offering unit's ID, which can differ for departments with the same label.
			if (row.DEPT_CD) kept.DEPT_CD = row.DEPT_CD;
			found.set(sectionOf(row), kept);
		}
	};
	for (const division of DIVISIONS) {
		const all = await search(division);
		keep(all);
		if (all.length || !BY_DEPARTMENT.includes(division)) continue;
		for (const college of options('COL', division)) {
			for (const department of options('DPT', division).filter(({ UP_CD }) => UP_CD === college.CD)) keep(await search(division, college.CD, department.CD));
		}
	}
	return [...found.values()];
}

const DAYS = '월화수목금토일';

/**
 * When the periods from 0 to 10 begin and end, in minutes. The university's table has no others,
 * though a few evening classes are in periods 11 and 12.
 */
const PERIODS = [
	[480, 530], [540, 615], [630, 705], [720, 795], [810, 885], [900, 975], [990, 1065],
	[1080, 1130], [1140, 1190], [1200, 1250], [1260, 1310]
];

/**
 * The classes of summer and winter (계절수업) have periods of their own, of 50 minutes with 10 between them. From the notices
 * of both in 2026, https://stat.korea.ac.kr/stat/community/notice_under.do?mode=view&articleNo=806705 and 1587910.
 */
const SHORT_PERIODS = Array.from({ length: 9 }, (_, i) => (i ? [480 + 60 * i, 530 + 60 * i] : []));

/** The periods of a term. */
const periodsOf = (term: string) => (parseTermKey(term).term % 2 ? PERIODS : SHORT_PERIODS);

/** "월(4) L-P 206호": a day, periods and a room. The day can be 미정, not decided, and the periods and the room can be missing. */
const MEETING = /^(\S+?)(?:\((\d+)(?:-(\d+))?\)|\s|$)\s*(.*)$/;

const meetings = (text: string) => text.split(/<br>|[\r\n]+/).map((line) => MEETING.exec(line.trim())).filter((match) => match !== null);

/** The times in Korean, without those of periods that have no hours in that term. */
export function parseTimes(text: string, term: string): TimeSlot[] {
	const hours = periodsOf(term);
	const slots = meetings(text).flatMap(([, day, first, last = first]): TimeSlot[] => {
		const date = DAYS.indexOf(day);
		const periods = first === undefined ? [] : hours.slice(Number(first), Number(last) + 1).filter((period) => period.length);
		if (date < 0 || !periods.length) return [];
		const [[start], [, end]] = [periods[0], periods.at(-1)!];
		return [{ date, sh: Math.floor(start / 60), sm: start % 60, eh: Math.floor(end / 60), em: end % 60 }];
	});
	// A class in two rooms at once is there twice.
	return slots.filter((slot, i) => slots.findIndex((other) => other.date === slot.date && other.sh === slot.sh && other.sm === slot.sm && other.eh === slot.eh) === i);
}

/** Whether a class is in a period that the table has no hours for. */
export const untimed = (text: string, term: string) => meetings(text).some(([, , first, last = first]) => Number(last) >= periodsOf(term).length);

/** The rooms of all meetings, one per line: "L-P 206호" in Korean, and "142-206" in English, with the university's code of the building. */
export function parseRooms(text: string, locale: Locale): string | null {
	const rooms = meetings(text).map(([, , , , room]) => room.replace(/([가-힣)])(?=[A-Z]?\d)/, '$1 ').replace(/\s+/g, ' ')).filter(Boolean);
	const written = rooms.map((room) => {
		const place = locale === 'en' ? building(room) : null;
		return place ? [place.code, place.room].filter(Boolean).join('-') : room;
	});
	return [...new Set(written)].join('\n') || null;
}

/** "김진규,이명현, <br>최정현" are three, and "Kim, Jin Kyu,Yi, Myounghyoun" are two. */
export function parseProfessors(text: string): string[] {
	return [...new Set(text.split(/\s*,?\s*(?:<br>|[\r\n])\s*|,(?!\s)/).map((name) => name.trim()).filter(Boolean))];
}

const sectionOf = (row: Row) => `${row.COUR_CD} ${row.COUR_CLS}`;
const clean = (text: string) => text.replace(/\s+/g, ' ').trim();

/**
 * Both catalogs of a term, whose key tells its periods. `numbers` are those of the departments by their Korean name, which go on
 * with every new one, as timetables and links are saved with them.
 */
export function toCatalogs(rows: Record<Locale, Row[]>, numbers: Record<string, number>, version: number, term: string): Record<Locale, Catalog> {
	const english = new Map(rows.en.map((row) => [sectionOf(row), row]));
	for (const name of [...new Set(rows.ko.map(({ DEPARTMENT }) => clean(DEPARTMENT)))].sort()) {
		if (name) numbers[name] ??= Math.max(0, ...Object.values(numbers)) + 1;
	}
	const convert = (locale: Locale): Catalog => {
		const deptMap: Record<string, string> = {};
		const data = rows.ko.map((row): Lecture => {
			const other = locale === 'en' ? english.get(sectionOf(row)) : undefined;
			// What is missing in English stays as it is.
			const say = (field: (typeof FIELDS)[number]) => clean(other?.[field] || row[field]);
			const dept = numbers[clean(row.DEPARTMENT)];
			if (dept !== undefined) deptMap[dept] ??= say('DEPARTMENT');
			const korean = parseProfessors(row.PROF_NM);
			// A single name can have a comma in English: "hwang,bit na".
			const prof = !other?.PROF_NM.trim() ? korean : korean.length < 2 ? [clean(other.PROF_NM)] : parseProfessors(other.PROF_NM);
			return {
				title: say('COUR_NM'),
				type: say('ISU_NM'),
				code: row.COUR_CD,
				group: row.COUR_CLS,
				...(row.DEPT_CD && { kcode: row.DEPT_CD }),
				...(dept !== undefined && { dept }),
				...(prof.length && { prof }),
				where: parseRooms(row.TIME_ROOM, locale),
				time: parseTimes(row.TIME_ROOM, term),
				credit: Number(row.CREDIT) || 0
			};
		});
		return { data, version, deptMap };
	};
	return { ko: convert('ko'), en: convert('en') };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [terms = '', folder = 'node_modules/.cache/korea'] = process.argv.slice(2);
	mkdirSync(folder, { recursive: true });
	const fileOf = (term: string, locale: Locale) => join(folder, `courses_${term}_${locale}.json`);
	const load = async (term: string, locale: Locale): Promise<Row[]> => {
		const file = fileOf(term, locale);
		if (!existsSync(file)) writeFileSync(file, JSON.stringify(await download(term, locale)));
		return JSON.parse(readFileSync(file, 'utf8'));
	};
	const departments = 'src/schools/korea/departments.json';
	const numbers: Record<string, number> = existsSync(departments) ? JSON.parse(readFileSync(departments, 'utf8')) : {};
	const saved: string[] = [];
	for (const term of terms.split(',').filter(Boolean).sort()) {
		const cached = existsSync(fileOf(term, 'ko'));
		const ko = await load(term, 'ko');
		const timed = ko.filter(({ TIME_ROOM }) => parseTimes(TIME_ROOM, term).length).length;
		if (timed < ko.length / 2 || !ko.length) {
			console.log(`${term}: not published, ${timed} of ${ko.length} courses have a time`);
			continue;
		}
		const catalogs = toCatalogs({ ko, en: await load(term, 'en') }, numbers, Math.round(statSync(fileOf(term, 'ko')).mtimeMs), term);
		await fillSyllabi('korea', term, catalogs, join(folder, 'syllabi'), planLimit(cached));
		for (const locale of ['ko', 'en'] as const) {
			mkdirSync(`static/korea/${locale}`, { recursive: true });
			const text = JSON.stringify(catalogs[locale]);
			writeFileSync(`static/korea/${locale}/result_${term}.json`, text);
			console.log(`${term} ${locale}: ${catalogs[locale].data.length} courses, ${(text.length / 1e6).toFixed(1)} MB`);
		}
		const hidden = ko.filter(({ TIME_ROOM }) => untimed(TIME_ROOM, term));
		console.log(`${timed} with a time. In periods without hours: ${hidden.map(sectionOf).join(', ') || 'none'}`);
		saved.push(term);
	}
	if (!saved.length) throw new Error('No courses');
	writeFileSync(departments, JSON.stringify(numbers, null, '\t') + '\n');
	addTerms('korea', saved);
}
