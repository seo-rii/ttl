/**
 * UNIST's public Browse Open Courses. Run `node crawler/unist.ts 2026_1,2026_3 [folder]` with Playwright
 * as described in the README. A previously collected term can be rebuilt without a browser.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Locale } from '../src/lib/core/preferences.ts';
import { parseTermKey } from '../src/lib/core/terms.ts';
import type { Catalog, Lecture, TimeSlot } from '../src/lib/core/types.ts';
import { namedPlace } from '../src/schools/unist/places.ts';
import { openBrowser, PATIENCE } from './browser.ts';
import { addTerms } from './semesters.ts';
import { PlanReports } from './plan-reports.ts';
import { prepareUnistViewer, readUnistPlans } from './unist-plans.ts';

const PAGE = 'https://s4hana.unist.ac.kr/sap/bc/webdynpro/sap/zcmw5223_hp?sap-language=';
const TERMS = {
	ko: ['', '1 학기', '여름학기', '2 학기', '겨울학기'],
	en: ['', '1st Semester', 'Summer Semester', '2nd Semester', 'Winter Semester']
};

const HEADS = {
	ko: ['개설학과', '과목번호', '교과목명', '교수명', '학점/이론/실습', '정원', '강의시간(강의실)', '과정'],
	en: ['Course offered from', 'Course Code', 'Course Title', "Professor's Name", 'Credits/lecture/experiment',
		'Capacity', 'Lecture Time(Lecture Room)', 'Program']
};

export interface Row {
	department: string;
	section: string;
	title: string;
	professors: string;
	credits: string;
	capacity: string;
	meeting: string;
	level: string;
}

export function readTable([head, ...rows]: string[][], locale: Locale): Row[] {
	const columns = HEADS[locale].map((name) => head?.indexOf(name) ?? -1);
	if (columns.includes(-1)) throw new Error(`The UNIST table has no ${HEADS[locale][columns.indexOf(-1)]}`);
	return rows.flatMap((cells) => {
		if (cells.length === 1 && /데이터가 없습니다|does not contain any data/.test(cells[0])) return [];
		const [department, section, title, professors, credits, capacity, meeting, level] = columns.map((index) => cells[index]);
		if (!department || !section || !title || cells.length !== head.length) throw new Error('Incomplete UNIST course');
		return [{ department, section, title, professors, credits, capacity, meeting, level }];
	});
}

/**
 * The "Major" tab opens on mathematical sciences. On the other tab search each active college's departments
 * with the undergraduate programme and all majors. A department includes courses of others that it recognises.
 */
async function search(page: any, term: string, locale: Locale, reports: PlanReports): Promise<Row[]> {
	const { year, term: part } = parseTermKey(term);
	const ko = locale === 'ko';
	if (ko && reports.pending) await prepareUnistViewer(page);
	const fields = page.locator('input:visible'), entries = page.locator('[ct=LIB_I]:visible');
	const settle = async () => {
		await page.waitForTimeout(500);
		await page.waitForLoadState('networkidle', { timeout: PATIENCE });
		await page.waitForTimeout(250);
	};
	const menu = async (i: number): Promise<string[]> => {
		await fields.nth(i).click();
		await page.waitForTimeout(350);
		return (await entries.allInnerTexts()).map((name: string) => name.trim());
	};
	const choices = async (i: number) => {
		const names = await menu(i);
		await page.keyboard.press('Escape');
		await page.waitForTimeout(200);
		return names;
	};
	const selected = async (i: number) => (await fields.nth(i).inputValue()).trim();
	const choose = async (i: number, name: string) => {
		if (await selected(i) === name) return;
		const at = (await menu(i)).indexOf(name);
		if (at < 0) throw new Error(`The search form has no ${name}`);
		await entries.nth(at).click();
		await settle();
		if (await selected(i) !== name) throw new Error(`Could not select ${name}`);
	};

	await page.goto(PAGE + locale, { waitUntil: 'domcontentloaded', timeout: PATIENCE });
	await page.waitForSelector('input:visible', { timeout: PATIENCE });
	await settle();
	const yearLabel = String(year) + (ko ? '학년도' : '');
	if (!(await choices(0)).includes(yearLabel)) return [];
	await choose(0, yearLabel);
	await choose(1, TERMS[locale][part]);
	await page.getByText(ko ? '전체학부' : 'Another school', { exact: true }).first().click();
	await settle();
	await choose(2, ko ? '학사과정' : 'Undergraduate Course');
	const colleges = (await choices(3)).filter((name) => !/대학원|Graduate School|학부\(기존\)|^Undergraduate School$/.test(name));
	if (!colleges.length) throw new Error('No undergraduate colleges on the UNIST form');
	const result: Row[] = [];
	for (const college of colleges) {
		await choose(3, college);
		const departments = await choices(4);
		if (!departments.length) throw new Error(`No departments listed in ${college}`);
		for (const department of departments) {
			await choose(4, department);
			await choose(5, ko ? '전체' : 'All');
			const done = page.waitForResponse((response: any) => response.request().method() === 'POST', { timeout: PATIENCE });
			await page.locator('[ct=B]:visible').first().click();
			await (await done).finished();
			await settle();
			// The selector can already show the coming semester when the list is still closed.
			const messages: string[] = await page.locator('[role=dialog]:visible').allInnerTexts();
			if (messages.some((text) => text.includes('학사력 기간이 아닙니다'))) return [];
			if (messages.length) throw new Error(messages.join(' '));
			const table: string[][] = await page.$$eval('tr[rr], tr[role=row]', (rows: Element[]) => rows.map((row) =>
				[...row.querySelectorAll<HTMLElement>(':scope > td, :scope > th')].map((cell) => cell.innerText.replace(/\u00a0/g, ' ').trim())));
			const rows = readTable(table, locale);
			result.push(...rows);
			if (ko && reports.pending) await readUnistPlans(page, rows, reports);
		}
	}
	return result;
}

const DAYS = '월화수목금토일';
const lines = (value: string) => value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);

/** "화 목 10:30-12:10 (110-N106-1)". A lab can have a room but no time, and a room may contain parentheses. */
export function meetings(text: string): { time: TimeSlot[]; rooms: string[] } {
	const slots = new Map<string, TimeSlot>();
	const rooms = new Set<string>();
	for (const line of lines(text)) {
		const match = /^(?:([월화수목금토일 ]+)\s+(\d\d):(\d\d)-(\d\d):(\d\d)\s*)?\((.*)\)$/.exec(line);
		if (!match) throw new Error(`Unknown UNIST class time: ${line}`);
		const [, days, h1, m1, h2, m2, place] = match;
		const room = place.trim().replace(/^(\d{3})동\s*(.+)호$/, '$1-$2');
		if (room) rooms.add(room);
		if (!days) continue;
		const [sh, sm, eh, em] = [h1, m1, h2, m2].map(Number);
		if (sh >= 24 || sm >= 60 || eh > 24 || em >= 60 || sh * 60 + sm >= eh * 60 + em) throw new Error(`Invalid hours: ${line}`);
		for (const day of days.replace(/\s/g, '')) {
			const date = DAYS.indexOf(day);
			slots.set(`${date}/${sh}:${sm}-${eh}:${em}`, { date, sh, sm, eh, em });
		}
	}
	const time = [...slots.values()].sort((a, b) => a.date - b.date || a.sh - b.sh || a.sm - b.sm);
	return { time, rooms: [...rooms] };
}

/** Broad groups of the departments offering the courses. Required courses depend on the student's curriculum. */
function typeOf(department: string, locale: Locale) {
	if (department === '미래인재학부') return locale === 'ko' ? '기초' : 'Foundation';
	if (department === '인문학부') return locale === 'ko' ? '교양' : 'Liberal Arts';
	return locale === 'ko' ? '전공' : 'Major';
}

export function toCatalogs(rows: Row[], titles: Row[], numbers: Record<string, number>, version: number): Record<Locale, Catalog> {
	const english = new Map(titles.map((row) => [row.section, row]));
	const unique = new Map<string, Row>();
	for (const row of rows) {
		const before = unique.get(row.section);
		if (before && (before.meeting !== row.meeting || before.title !== row.title)) throw new Error(`Conflicting UNIST section ${row.section}`);
		unique.set(row.section, row);
	}
	const sections = [...unique.values()].sort((a, b) => a.section.localeCompare(b.section, 'en'));
	for (const name of [...new Set(sections.map((row) => row.department))].sort()) {
		numbers[name] ??= Math.max(0, ...Object.values(numbers)) + 1;
	}
	const convert = (locale: Locale): Catalog => {
		const deptMap: Record<string, string> = {};
		const data = sections.map((row): Lecture => {
			const translated = locale === 'en' ? english.get(row.section) : undefined;
			const dept = numbers[row.department];
			deptMap[dept] = translated?.department || deptMap[dept] || row.department;
			const match = /^([A-Z][A-Z0-9]+\d{3})(\d{2})$/.exec(row.section);
			const credit = Number(row.credits.split('/')[0]);
			if (!match || !Number.isFinite(credit)) throw new Error(`Invalid course or credits: ${row.section} ${row.credits}`);
			const [, code, group] = match;
			const { time, rooms } = meetings(row.meeting);
			const prof = lines(translated?.professors || row.professors);
			return {
				title: translated?.title || row.title,
				type: typeOf(row.department, locale),
				code, group, dept,
				...(prof.length && { prof }),
				where: rooms.map((room) => namedPlace(room, locale)).join('\n') || null,
				time, credit,
				...(Number(row.capacity) > 0 && { cap: Number(row.capacity) })
			};
		});
		return { data, version, deptMap };
	};
	return { ko: convert('ko'), en: convert('en') };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [terms = '', folder = 'node_modules/.cache/unist'] = process.argv.slice(2);
	const departments = 'src/schools/unist/departments.json';
	const numbers: Record<string, number> = existsSync(departments) ? JSON.parse(readFileSync(departments, 'utf8')) : {};
	const wanted = [...new Set(terms.split(',').filter(Boolean))].sort();
	mkdirSync(folder, { recursive: true });
	const saved: string[] = [];
	let browser: Awaited<ReturnType<typeof openBrowser>> | undefined;
	try {
		for (const term of wanted) {
			parseTermKey(term);
			const lists = {} as Record<Locale, Row[]>;
			const versions: number[] = [];
			const reports = new PlanReports('unist', term, folder);
			for (const locale of ['ko', 'en'] as const) {
				const file = join(folder, `${locale}_${term}.json`);
				if (!existsSync(file) || (locale === 'ko' && Number(process.env.TTL_PLAN_LIMIT) > 0)) {
					browser ??= await openBrowser('unist.ac.kr');
					const rows = await browser.visit(`UNIST ${term} ${locale}`, (page) => search(page, term, locale, reports));
					if (!existsSync(file) && !rows.length) break;
					if (!existsSync(file)) writeFileSync(file, JSON.stringify(rows));
				}
				lists[locale] = JSON.parse(readFileSync(file, 'utf8'));
				versions.push(Math.round(statSync(file).mtimeMs));
			}
			if (!lists.ko || !lists.en) {
				console.log(`${term}: not published in both languages`);
				continue;
			}
			const catalogs = toCatalogs(lists.ko, lists.en, numbers, Math.min(...versions));
			reports.apply(catalogs);
			const { data } = catalogs.ko;
			const timed = data.filter(({ time }) => time.length).length;
			if (!data.length || timed < data.length / 2) {
				console.log(`${term}: not published, ${timed} of ${data.length} sections have times`);
				continue;
			}
			for (const locale of ['ko', 'en'] as const) {
				mkdirSync(`static/unist/${locale}`, { recursive: true });
				writeFileSync(`static/unist/${locale}/result_${term}.json`, JSON.stringify(catalogs[locale]));
			}
			console.log(`${term}: ${data.length} sections, ${timed} with times`);
			saved.push(term);
		}
	} finally {
		await browser?.close();
	}
	if (!saved.length) throw new Error('No courses');
	writeFileSync(departments, JSON.stringify(numbers, null, '\t') + '\n');
	addTerms('unist', saved);
}
