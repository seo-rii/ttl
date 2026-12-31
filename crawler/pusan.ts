/**
 * Saves the catalogs of Pusan National University from its public course list (수강편람), which works in a browser only:
 * `node crawler/pusan.ts 2026_3,2026_4 [folder]`, with Playwright as the README says. The rows are kept in the folder, and read
 * from there if they are in it, which needs no browser. A term that the list does not have yet is left out.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Locale } from '../src/lib/core/preferences.ts';
import { parseTermKey } from '../src/lib/core/terms.ts';
import type { Catalog, Lecture, TimeSlot } from '../src/lib/core/types.ts';
import { englishPlace } from '../src/schools/pusan/places.ts';
import { openBrowser, PATIENCE } from './browser.ts';
import { addTerms } from './semesters.ts';
import { addExams } from './pusan-exams.ts';
import { PlanReports } from './plan-reports.ts';
import { readPusanPlans } from './pusan-plans.ts';

const PAGE = 'https://onestop.pusan.ac.kr/page?menuCD=000000000000335';

/** A section as the list has it, as far as it is used. The staff numbers and the remarks are not kept. */
export interface Row {
	SUBJ_NO: string;
	CLASS_NO: string;
	SUBJ_NM: string;
	SUBJ_ENG_NM: string | null;
	/** 전공필수, 효원핵심교양 … */
	SUBJ_GCD_NM: string;
	SUBJ_GCD_ENG_NM: string;
	/** "0001" for undergraduates. */
	COURSE_COLL_GRAD_GCD: string;
	/** "기계공학부", which the list has with a telephone number: "기계공학부<br/>(051-…)" */
	MNG_DEPT_NM: string | null;
	CRDT: string;
	LECAPPLY_LIMIT_INWON_CNT: number | null;
	/** "정현우 외 3명" */
	PROF_NM: string | null;
	/** "정현우Other 3" */
	PROF_ENG_NM: string | null;
	/** "월 09:00(75) 306-204,<br/> 화 14:00-17:00 양산Y15-314" */
	TIMETABLE_SUMMARY_INFO: string | null;
}

/** What the list gives for one part of a term. */
export type List = { rows: Row[]; leap?: true };

const FIELDS: (keyof Row)[] = [
	'SUBJ_NO', 'CLASS_NO', 'SUBJ_NM', 'SUBJ_ENG_NM', 'SUBJ_GCD_NM', 'SUBJ_GCD_ENG_NM', 'COURSE_COLL_GRAD_GCD', 'MNG_DEPT_NM', 'CRDT',
	'LECAPPLY_LIMIT_INWON_CNT', 'PROF_NM', 'PROF_ENG_NM', 'TIMETABLE_SUMMARY_INFO'
];

/** What is kept of a row of the list, without the telephone number of the department. */
export const toRow = (section: Record<string, unknown>) => Object.fromEntries(FIELDS.map((field) => {
	const value = section[field] ?? null;
	return [field, field === 'MNG_DEPT_NM' && value ? String(value).replace(/<br\/>.*/s, '') : value];
})) as unknown as Row;

/** The university has two terms between semesters: the usual one (계절수업), and one with a few courses (도약수업). */
export const PARTS: Record<string, { code: string; leap?: true }[]> = {
	1: [{ code: '0010' }],
	2: [{ code: '0011' }, { code: '0012', leap: true }],
	3: [{ code: '0020' }],
	4: [{ code: '0021' }, { code: '0022', leap: true }]
};

/** The searches that make up a part of a term, by the fields of the form: each 과목구분, and what the professional schools offer to undergraduates. */
const SEARCHES: Record<string, string>[] = [
	...['1', '2', '3', '4', '5'].map((kind) => ({ SCH_COURSE_COLL_GRAD_GCD: '', SCH_COLL_GRAD_GCD: '0001', SCH_SUBJ_GBN: kind })),
	{ SCH_COURSE_COLL_GRAD_GCD: '0001', SCH_COLL_GRAD_GCD: '0002' }
];

/**
 * Fills in the form for each search and takes what the page has for its Excel button, which is all rows at once.
 * There is nothing if the form does not have the year or the term.
 */
async function search(page: any, term: string, reports: PlanReports): Promise<List[] | null> {
	const { year, term: part } = parseTermKey(term);
	const fill = async (fields: Record<string, string>) => {
		await page.evaluate((fields: Record<string, string>) => {
			const { $ } = window as any;
			for (const [field, value] of Object.entries(fields)) if ($(`#${field}`).val() !== value) $(`#${field}`).val(value).change();
		}, fields);
		await page.waitForTimeout(1000);
		await page.waitForLoadState('networkidle');
		return page.evaluate((fields: Record<string, string>) => Object.entries(fields).every(([field, value]) => (window as any).$(`#${field}`).val() === value), fields);
	};
	await page.goto(PAGE, { waitUntil: 'networkidle', timeout: PATIENCE });
	const lists: List[] = [];
	for (const { code, leap } of PARTS[part]) {
		if (!(await fill({ SCH_SYEAR: String(year), SCH_TERM_GCD: code }))) return null;
		const rows: Row[] = [];
		for (const fields of SEARCHES) {
			// The page chooses a 과목구분 itself after the others.
			const { SCH_SUBJ_GBN: kind, ...others } = fields;
			if (!(await fill(others)) || (kind && !(await fill({ SCH_SUBJ_GBN: kind })))) throw new Error(`The search form does not take ${JSON.stringify(fields)}`);
			await page.evaluate('totalCnt = -1; fn_sch()');
			await page.waitForFunction('totalCnt >= 0', null, { timeout: PATIENCE });
			const found: Record<string, unknown>[] = await page.evaluate(`totalCnt == 0 ? [] : new Promise((resolve) => {
				gfn_com_excelDownloadFile = (columns, rows) => resolve(rows);
				fn_excelDownload();
			})`);
			rows.push(...found.map(toRow));
			if (reports.pending) await readPusanPlans(page, found, reports);
		}
		lists.push({ rows, ...(leap && { leap }) });
	}
	return lists;
}

const DAYS = '월화수목금토일';
const ONLINE = '사이버수업';

/** "월 09:00(75) 306-204" with the length in minutes, or "화 14:00-17:00 양산Y15-314". What is online has a day at most. */
const MEETING = /^([월화수목금토일]) (\d\d):(\d\d)(?:\((\d+)\)|-(\d\d):(\d\d))\s*(.*)$/;
const meetings = (text: string | null) => (text ?? '').split('<br/>').map((part) => part.trim().replace(/,$/, '').trim()).filter(Boolean);

export function parseTimes(text: string | null): TimeSlot[] {
	const slots = new Map<string, TimeSlot>();
	for (const part of meetings(text)) {
		const [, day, hour, minute, length, toHour, toMinute] = MEETING.exec(part) ?? [];
		if (!day) {
			if (!part.endsWith(ONLINE)) throw new Error(`Unknown time: ${part}`);
			continue;
		}
		const start = Number(hour) * 60 + Number(minute);
		const end = length ? start + Number(length) : Number(toHour) * 60 + Number(toMinute);
		const slot = { date: DAYS.indexOf(day), sh: Math.floor(start / 60), sm: start % 60, eh: Math.floor(end / 60), em: end % 60 };
		// A class in several rooms has a line for each.
		slots.set(JSON.stringify(slot), slot);
	}
	return [...slots.values()].sort((a, b) => a.date - b.date || a.sh - b.sh || a.sm - b.sm);
}

/** "(외부)병원실습" is "병원실습 (외부)". Of an address only the site is left, unless the list has mangled that too. */
function outside(place: string): string {
	const site = place.replace(/^https?:\/\//, '').replace(/\/.*/, '').trim();
	return !site || (site !== place && /[가-힣]/.test(site)) ? '외부' : `${site} (외부)`;
}

const ENGLISH_PLACES: Record<string, string> = {
	[ONLINE]: 'Online',
	외부: 'Off campus',
	병원실습: 'Hospital',
	실습기관: 'Place of practice',
	모듈러강의실: 'Modular classroom',
	지역사회기여센터: 'Community Service Center',
	'각종 멘토링 활동장소': 'Places of mentoring',
	'원격 강의': 'Online'
};

function english(room: string): string {
	const place = room.replace(/ \(외부\)$/, '');
	return `${ENGLISH_PLACES[place] ?? englishPlace(place)}${place === room ? '' : ' (off campus)'}`;
}

/** The rooms, one per line, and the online part last. */
export function parseRooms(text: string | null, locale: Locale): string | null {
	const rooms = new Set(meetings(text).flatMap((part) => {
		const place = MEETING.exec(part)?.[7] ?? '';
		return place.startsWith('(외부)') ? outside(place.slice(4)) : place || [];
	}));
	if (meetings(text).some((part) => part.endsWith(ONLINE))) rooms.add(ONLINE);
	return [...rooms].map((room) => (locale === 'ko' ? room : english(room))).join('\n') || null;
}

/** "정현우 외 3명", and "Hahm, Doshik and 3 others" for "Hahm, DoshikOther 3". */
export function parseTeacher(row: Pick<Row, 'PROF_NM' | 'PROF_ENG_NM'>, locale: Locale): string[] | undefined {
	const name = ((locale === 'en' && row.PROF_ENG_NM) || row.PROF_NM || '').replace(/\s+/g, ' ').trim();
	const english = name.replace(/\s*Other (\d+)$/, (_, others) => ` and ${others} other${others === '1' ? '' : 's'}`).replace(/,(?=\S)/, ', ');
	return name ? [locale === 'en' ? english : name] : undefined;
}

/** "현악·성악전공" for "현악.성악전공<br/>(051-…)". */
export const departmentName = (name: string | null) => (name ?? '').replace(/<br\/>.*/, '').replace(/\./g, '·').trim() || '미지정';

/** The number of a department, which timetables and links are saved with, and its English name. */
export type Departments = Record<string, { number: number; en: string }>;

/** Both catalogs of a term. New departments are added to the others, with their Korean name until there is another. */
export function toCatalogs(lists: List[], departments: Departments, version: number): Record<Locale, Catalog> {
	const sections = new Map(lists.flatMap(({ rows, leap }) => rows
		.filter(({ COURSE_COLL_GRAD_GCD }) => COURSE_COLL_GRAD_GCD === '0001')
		.map((row) => [`${row.SUBJ_NO}-${row.CLASS_NO}`, { row, leap }] as const)));
	const sorted = [...sections].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, section]) => section);
	for (const name of [...new Set(sorted.map(({ row }) => departmentName(row.MNG_DEPT_NM)))].sort()) {
		departments[name] ??= { number: Math.max(0, ...Object.values(departments).map(({ number }) => number)) + 1, en: name };
	}
	const convert = (locale: Locale): Catalog => {
		const deptMap: Record<string, string> = {};
		const data = sorted.map(({ row, leap }): Lecture => {
			const department = departmentName(row.MNG_DEPT_NM), { number, en } = departments[department];
			deptMap[number] = locale === 'ko' ? department : en;
			const type = locale === 'ko' ? row.SUBJ_GCD_NM : row.SUBJ_GCD_ENG_NM;
			const prof = parseTeacher(row, locale);
			return {
				title: ((locale === 'en' && row.SUBJ_ENG_NM?.trim()) || row.SUBJ_NM).replace(/\s+/g, ' ').trim(),
				type: leap ? `${type} (${locale === 'ko' ? '도약수업' : 'Doyak session'})` : type,
				code: row.SUBJ_NO,
				group: row.CLASS_NO,
				dept: number,
				...(prof && { prof }),
				where: parseRooms(row.TIMETABLE_SUMMARY_INFO, locale),
				time: parseTimes(row.TIMETABLE_SUMMARY_INFO),
				credit: Number(row.CRDT) || 0,
				...(row.LECAPPLY_LIMIT_INWON_CNT && { cap: row.LECAPPLY_LIMIT_INWON_CNT })
			};
		});
		return { data, version, deptMap };
	};
	return { ko: convert('ko'), en: convert('en') };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [terms, folder = 'node_modules/.cache/pusan'] = process.argv.slice(2);
	if (!terms) throw new Error('node crawler/pusan.ts <year>_<term>[,…] [folder]');
	mkdirSync(folder, { recursive: true });
	const wanted = terms.split(',').filter(Boolean).sort();
	const fileOf = (term: string) => join(folder, `courses_${term}.json`);
	const missing = wanted.filter((term) => !existsSync(fileOf(term)) || Number(process.env.TTL_PLAN_LIMIT) > 0);
	if (missing.length) {
		const browser = await openBrowser('pusan.ac.kr');
		try {
			for (const term of missing) {
				const reports = new PlanReports('pusan', term, folder);
				const lists = await browser.visit(`Pusan ${term}`, (page) => search(page, term, reports));
				if (!existsSync(fileOf(term)) && lists?.some(({ rows }) => rows.length)) writeFileSync(fileOf(term), JSON.stringify(lists));
			}
		} finally {
			await browser.close();
		}
	}
	const file = 'src/schools/pusan/departments.json';
	const departments: Departments = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
	const saved: string[] = [];
	for (const term of wanted) {
		if (!existsSync(fileOf(term))) {
			console.log(`${term}: not in the list`);
			continue;
		}
		const catalogs = toCatalogs(JSON.parse(readFileSync(fileOf(term), 'utf8')), departments, Math.round(statSync(fileOf(term)).mtimeMs));
		await addExams(term, folder, catalogs);
		new PlanReports('pusan', term, folder).apply(catalogs);
		const { data } = catalogs.ko;
		const timed = data.filter(({ time }) => time.length).length;
		if (timed < data.length / 2 || !data.length) {
			console.log(`${term}: not published, ${timed} of ${data.length} courses have a time`);
			continue;
		}
		for (const locale of ['ko', 'en'] as const) {
			mkdirSync(`static/pusan/${locale}`, { recursive: true });
			writeFileSync(`static/pusan/${locale}/result_${term}.json`, JSON.stringify(catalogs[locale]));
		}
		console.log(`${term}: ${data.length} courses, ${timed} with a time, ${data.filter(({ where }) => where).length} with a place`);
		saved.push(term);
	}
	if (!saved.length) throw new Error('No courses');
	const unnamed = Object.keys(departments).filter((name) => departments[name].en === name);
	if (unnamed.length) console.log(`No English name yet: ${unnamed.join(', ')}`);
	writeFileSync(file, JSON.stringify(departments, null, '\t') + '\n');
	addTerms('pusan', saved);
}
