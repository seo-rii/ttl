/**
 * Yonsei University's public Course Catalogue and Syllabus (학부(신촌), all campuses).
 * https://portal.yonsei.ac.kr/ui/ → 수강편람조회. The public form includes both languages.
 * node crawler/import.js yonsei 2026_1,2026_3 [cache-root]
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseTermKey } from '../src/lib/core/terms.ts';
import type { Catalog, Lecture, TimeSlot } from '../src/lib/core/types.ts';
import { englishPlace } from '../src/schools/yonsei/places.ts';
import { englishType } from '../src/schools/yonsei/short.ts';
import { openBrowser, PATIENCE } from './browser.ts';
import { addTerms } from './semesters.ts';
import { addExams } from './yonsei-exams.ts';

const PAGE = 'https://underwood1.yonsei.ac.kr/com/lgin/SsoCtr/initExtPageWork.do?link=handbList&locale=ko';
const TERMS = ['', '1학기', '여름학기', '2학기', '겨울학기'];
const CODES = ['', '10', '11', '20', '21'];
const LIMIT = 200;
const FIELDS = [
	'syy', 'smtDivCd', 'campsBusnsCd', 'subjtnb', 'corseDvclsNo', 'prctsCorseDvclsNo', 'subjtNm', 'subjtEngNm',
	'estblDeprtCd', 'estblDeprtNm', 'subsrtDivNm', 'cgprfNm', 'cgprfEngNm', 'lctreTimeNm', 'lecrmNm', 'rmvlcYn'
] as const;
export type Row = Record<(typeof FIELDS)[number], string> & { cdt: number };

function pickFields(row: Row): Row {
	const values = Object.fromEntries(FIELDS.map((key) => [key, String(row[key] ?? '').trim()])) as Omit<Row, 'cdt'>;
	return { ...values, cdt: Number(row.cdt) };
}

/** The general search returns at most 200 rows. Ask by college, then drill into each major for large colleges. */
async function search(page: any, term: string) {
	const { year, term: part } = parseTermKey(term);
	const field = (i: number) => page.getByRole('combobox').nth(i);
	const yearField = page.getByRole('spinbutton');
	const response = async (method: string, key: string) => {
		const result = await page.waitForResponse(async (res: any) =>
			res.url().endsWith('/' + method + '.do') && Array.isArray((await res.json())[key]), { timeout: PATIENCE });
		return (await result.json())[key];
	};
	const options = (key: string): Promise<{ deptNm: string }[]> => response('findSchSlesHandbList', key);
	async function choose(index: number, label: string) {
		const input = field(index);
		if (await input.inputValue() === label) return;
		await input.locator('../..').locator('.cl-combobox-button').click();
		await page.waitForTimeout(200);
		const item = page.getByText(label, { exact: true }).last();
		// The dropdown mounts only part of a long list until we narrow the choices.
		if (!(await item.count())) await input.fill(label);
		await item.click();
		await page.waitForTimeout(160);
		if (await input.inputValue() !== label) throw new Error(`Unable to select ${label}`);
	}
	async function query(): Promise<Row[]> {
		const [rows] = await Promise.all([
			response('findAtnlcHandbList', 'dsSles251'),
			page.getByText('조회', { exact: true }).first().click()
		]);
		await page.waitForTimeout(500);
		const ok = page.getByText('확인', { exact: true });
		if (await ok.count()) await ok.last().click();
		if (rows.some((row: Row) => row.syy !== String(year) || row.smtDivCd !== CODES[part])) {
			throw new Error(`Unexpected term while looking up ${term}`);
		}
		return rows.map(pickFields);
	}

	let [colleges] = await Promise.all([
		options('dsUnivCd'), page.goto(PAGE, { waitUntil: 'domcontentloaded', timeout: PATIENCE })
	]);
	const delta = year - Number(await yearField.inputValue());
	for (let i = 0; i < Math.abs(delta); i++) {
		[colleges] = await Promise.all([
			options('dsUnivCd'), page.locator(delta < 0 ? '.cl-numbereditor-decrease' : '.cl-numbereditor-increase').click()
		]);
		await page.waitForTimeout(400);
	}
	if (await field(0).inputValue() !== TERMS[part]) {
		[colleges] = await Promise.all([options('dsUnivCd'), choose(0, TERMS[part])]);
	}
	if (await yearField.inputValue() !== String(year) || await field(1).inputValue() !== '학부(신촌)') {
		throw new Error(`Cannot select the Sinchon undergraduate program for ${term}`);
	}
	const all = await query();
	if (all.length < LIMIT) return all;
	const rows: Row[] = [];
	for (const { deptNm: college } of colleges) {
		const [majors] = await Promise.all([options('dsFaclyCd'), choose(2, college)]);
		if (await field(3).inputValue() !== '전체') throw new Error(`Cannot select all majors in ${college}`);
		const courses = await query();
		if (courses.length < LIMIT) {
			rows.push(...courses);
			continue;
		}
		if (!majors.length) throw new Error(`No majors found for ${college}`);
		for (const { deptNm: major } of majors) {
			await choose(3, major);
			const sections = await query();
			if (sections.length >= LIMIT) throw new Error(`Incomplete results for ${college} ${major}`);
			rows.push(...sections);
		}
	}
	return rows;
}

const DAYS = '월화수목금토일';

/**
 * A slash pairs a group of periods with its room. Parentheses indicate practice periods, e.g.
 * 월1,2/(목3,4), or 월1,2(월3) with room 교405(교405) for a lab in the same room.
 * Periods -1, 0, 1, ... start at 07:00, 08:00, 09:00, ... and last 50 minutes.
 * https://www.yonsei.ac.kr/bbs/sc/58/1014188/download.do
 */
export function parseSchedule(hours: string, places: string) {
	const rooms = places.split('/').map((room) => room.trim()
		.replace(/^(.+)\(\1\)$|^\((.+)\)\2$/, '$1$2')
		.replace(/^\((.+)\)$/, '$1'));
	const lines = [...new Set(rooms.filter(Boolean))];
	const periods: { date: number; hour: number; room: string }[] = [];
	for (const [i, group] of hours.split('/').entries()) {
		const room = rooms[i] ?? '';
		// Recorded videos permit overlaps. 동영상(중복수강불가) explicitly reserves the slot.
		// https://comm.yonsei.ac.kr/curriculum.html
		if (!group || room === '동영상콘텐츠') continue;
		let date = -1;
		for (const token of group.replace(/[()]/g, ',').split(',').filter(Boolean)) {
			const match = /^([월화수목금토일])?(-?\d+)$/.exec(token);
			if (!match) throw new Error(`Invalid Yonsei timetable: ${hours}`);
			if (match[1]) date = DAYS.indexOf(match[1]);
			const hour = 8 + Number(match[2]);
			if (date < 0 || hour < 7 || hour > 23) throw new Error(`Unknown period in ${hours}`);
			periods.push({ date, hour, room });
		}
	}
	const time: TimeSlot[] = [];
	periods.sort((a, b) => a.date - b.date || a.hour - b.hour);
	for (const { date, hour, room } of periods) {
		const prev = time.at(-1);
		const place = lines.length > 1 && room ? room : undefined;
		if (prev && prev.date === date && prev.room === place && prev.eh + 1 === hour) prev.eh = hour;
		else time.push({ date, sh: hour, sm: 0, eh: hour, em: 50, ...(place && { room: place }) });
	}
	return { where: lines.join('\n') || null, time };
}

/**
 * The international programs use Yonsei portal periods to reserve blocks with their own hours.
 * 2026 YISS: https://uic.yonsei.ac.kr/main/news.php?act=view&mid=m06_01_02&uid=14348
 * Internships: https://summer.yonsei.ac.kr/summer/notice/notice.do?articleNo=464784&attachNo=206002&mode=download#page=10
 * 2026 WAY: https://www.yonsei.ac.kr/bbs/sc/58/1015782/download.do#page=1
 */
const international: Record<string, [number, number, number, number]> = {
	'YISS 1-2': [9, 0, 10, 40], 'YISS 3-4': [11, 0, 12, 40], 'YISS 5-6': [13, 30, 15, 10],
	'YISS 1-3': [9, 0, 11, 30], 'YISS 5-7': [13, 0, 15, 30],
	'IEE3601 1-4': [9, 0, 12, 30], 'IEE3601 5-8': [14, 0, 17, 30],
	'WAY 1-4': [9, 30, 12, 25], 'WAY 5-8': [13, 30, 16, 25]
};

function schedule(row: Row) {
	const rooms = row.estblDeprtNm.startsWith('ROTC ') && row.lecrmNm === '제1강의실' ? '학군단 제1강의실' : row.lecrmNm;
	const meetings = parseSchedule(row.lctreTimeNm, rooms);
	if (row.syy !== '2026') return meetings;
	const program = row.estblDeprtNm.startsWith('Study Abroad Course 국제하계대학') ? (row.subjtnb === 'IEE3601' ? 'IEE3601' : 'YISS')
		: row.estblDeprtNm.startsWith('Study Abroad Course 국제동계대학') ? 'WAY' : null;
	if (program) {
		for (const slot of meetings.time) {
			const hours = international[`${program} ${slot.sh - 8}-${slot.eh - 8}`];
			if (!hours) throw new Error(`Unknown ${program} period for ${row.subjtnb}`);
			[slot.sh, slot.sm, slot.eh, slot.em] = hours;
		}
	}
	return meetings;
}

function category(row: Row) {
	const area = /^대학교양\([^)]+\) (.+)$/.exec(row.estblDeprtNm)?.[1];
	return row.subsrtDivNm === '대교' && area ? `대교(${area})` : row.subsrtDivNm;
}

/** The handbook lists the current curriculum first, then older GE categories and cross-listings. */
export function toCatalogs(rows: Row[], term: string, version: number): { ko: Catalog; en: Catalog } {
	const { year, term: part } = parseTermKey(term);
	const sections = new Map<string, Row>();
	for (const row of rows) {
		if (row.syy !== String(year) || row.smtDivCd !== CODES[part]) throw new Error(`Unexpected term in ${term}`);
		// 'Study Abroad Course' also returns some graduate sections, including in the Undergraduate filter.
		if (row.campsBusnsCd !== 's1' || row.rmvlcYn !== '0') continue;
		if (!row.subjtnb || !row.corseDvclsNo || !row.prctsCorseDvclsNo || !row.subjtNm || !Number.isFinite(row.cdt)) {
			throw new Error(`Incomplete section for ${row.subjtnb}`);
		}
		const id = `${row.subjtnb}-${row.corseDvclsNo}-${row.prctsCorseDvclsNo}`;
		if (!sections.has(id) || row.subsrtDivNm === '대교') sections.set(id, row);
	}
	const selected = [...sections.values()];
	const deptMap: Record<string, string> = {};
	const data = selected.map((row): Lecture => {
		const dept = Number(row.estblDeprtCd);
		if (!Number.isSafeInteger(dept) || !row.estblDeprtCd || !row.estblDeprtNm ||
			(deptMap[dept] && deptMap[dept] !== row.estblDeprtNm)) throw new Error(`Invalid department ${row.estblDeprtCd}`);
		deptMap[dept] = row.estblDeprtNm;
		const prof = row.cgprfNm.split(',').map((name) => name.trim()).filter(Boolean);
		return {
			title: row.subjtNm, type: category(row), code: row.subjtnb,
			group: `${row.corseDvclsNo}-${row.prctsCorseDvclsNo}`, dept, ...(prof.length && { prof }),
			...schedule(row), credit: row.cdt
		};
	});
	addExams(term, data);
	const english = data.map((lecture, index): Lecture => {
		const row = selected[index];
		const prof = row.cgprfEngNm.split('/').map((name) => name.trim()).filter(Boolean);
		// The portal's English room sometimes points at a different room number. Translate the Korean location.
		return {
			...lecture, title: row.subjtEngNm || lecture.title, type: englishType(lecture.type!),
			...(prof.length && { prof }), where: lecture.where?.split('\n').map(englishPlace).join('\n') || null,
			time: lecture.time.map((slot) => slot.room ? { ...slot, room: englishPlace(slot.room) } : slot)
		};
	});
	return { ko: { data, version, deptMap }, en: { data: english, version, deptMap } };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [terms = '', folder = 'node_modules/.cache/yonsei'] = process.argv.slice(2);
	mkdirSync(folder, { recursive: true });
	const saved: string[] = [];
	let browser: Awaited<ReturnType<typeof openBrowser>> | undefined;
	try {
		for (const term of new Set(terms.split(',').filter(Boolean))) {
			parseTermKey(term);
			const file = join(folder, `courses_${term}.json`);
			if (!existsSync(file)) {
				browser ??= await openBrowser('yonsei.ac.kr');
				const rows = await browser.visit(`Yonsei ${term}`, (page) => search(page, term));
				if (!rows.length) {
					console.log(`${term}: not published`);
					continue;
				}
				writeFileSync(file, JSON.stringify(rows));
			}
			const catalogs = toCatalogs(JSON.parse(readFileSync(file, 'utf8')).map(pickFields), term, Math.round(statSync(file).mtimeMs));
			const { data } = catalogs.ko;
			const timed = data.filter(({ time }) => time.length).length;
			if (!data.length || timed < data.length / 2) throw new Error(`Incomplete timetable for ${term}: ${timed}/${data.length} timed`);
			for (const locale of ['ko', 'en'] as const) {
				mkdirSync(`static/yonsei/${locale}`, { recursive: true });
				writeFileSync(`static/yonsei/${locale}/result_${term}.json`, JSON.stringify(catalogs[locale]));
			}
			console.log(`${term}: ${data.length} sections, ${timed} with times`);
			saved.push(term);
		}
	} finally {
		await browser?.close();
	}
	if (!saved.length) throw new Error('No courses');
	addTerms('yonsei', saved);
}
