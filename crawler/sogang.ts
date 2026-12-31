/**
 * Makes the catalogs of Sogang University from its public course list 개설교과목 정보, which works in a browser only:
 * `node crawler/sogang.ts 2026_3,2027_1 [folder]`, with Playwright as the README says. The rows are kept in the folder, and
 * read from there if they are in it, which needs no browser. A term in which few courses have a time yet is left out.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Locale } from '../src/lib/core/preferences.ts';
import { parseTermKey } from '../src/lib/core/terms.ts';
import type { Catalog, Lecture, TimeSlot } from '../src/lib/core/types.ts';
import { namedPlace } from '../src/schools/sogang/places.ts';
import { openBrowser, PATIENCE } from './browser.ts';
import { addTerms } from './semesters.ts';
import { refreshSogang, sogangPlans } from './sogang-plans.ts';

const PAGE = 'https://sis109.sogang.ac.kr/sap/bc/webdynpro/sap/zcmw9016?sap-language=KO';
const TERMS = ['', '1학기', '하계학기', '2학기', '동계학기'];
/** Undergraduate courses. */
const LEVEL = '대학';
/** What the page calls its fields. */
const FORM = { year: '#WD2A', term: '#WD54', level: '#WD88', search: '#WDCA' };

/** What is read of a section, by the heads of the columns. The notes, some with phone numbers, are not. */
const FIELDS = ['학과', '과목번호', '분반', '과목명', '학점', '수업시간/강의실', '교수진', '권장학년'] as const;
export type Row = Record<(typeof FIELDS)[number], string>;

const CONTACTS = /(?:\(?0\d{1,2}\)?[-. )]\s?)?(?<!\d)\d{3,4}-\d{4}(?!\d)|[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;

/** The columns that are kept of a row, without phone numbers and mail addresses, which the notes have. */
export function toRow(cells: Record<string, string>): Row {
	const lacking = FIELDS.filter((field) => typeof cells[field] !== 'string');
	if (lacking.length) throw new Error(`The course list has no ${lacking.join(', ')}`);
	return Object.fromEntries(FIELDS.map((field) => [field, cells[field].replace(CONTACTS, '')])) as Row;
}

/** Fills in the form and reads the table, whose rows have the heads of its columns as names. */
async function search(page: any, term: string): Promise<Record<string, string>[]> {
	const { year, term: part } = parseTermKey(term);
	const settle = async () => {
		await page.waitForTimeout(700);
		await page.waitForLoadState('networkidle');
		await page.waitForTimeout(500);
	};
	const chosen = async (field: string, text: string) => (await page.inputValue(field)).trim().startsWith(text);
	/** Chooses the entry of a list that begins with a text, which the page may answer with another form. */
	const pick = async (field: string, text: string) => {
		if (await chosen(field, text)) return;
		await page.click(field);
		await page.waitForTimeout(700);
		const entries = page.locator('[ct=LIB_I]:visible'), names: string[] = await entries.allInnerTexts();
		const at = names.findIndex((name) => name.trim().startsWith(text));
		if (at < 0) throw new Error(`The form has no ${text}, but ${names.join(', ')}`);
		await entries.nth(at).click();
		await settle();
		if (!(await chosen(field, text))) throw new Error(`The form did not take ${text}`);
	};
	await page.goto(PAGE, { waitUntil: 'networkidle', timeout: PATIENCE });
	if (!(await page.$(FORM.search))) throw new Error('The search form looks different');
	await pick(FORM.year, String(year));
	await pick(FORM.term, TERMS[part]);
	await pick(FORM.level, LEVEL);
	await page.waitForTimeout(1500);
	await page.click(FORM.search);
	await page.waitForFunction(() => document.querySelectorAll('tr[rr]').length > 1, null, { timeout: PATIENCE, polling: 1000 });
	await page.waitForTimeout(3000);
	const [head, ...rows]: string[][] = await page.$$eval('tr[rr], tr[role=row]', (rows: Element[]) => rows.map((row) =>
		[...row.querySelectorAll<HTMLElement>(':scope > td, :scope > th')].map((cell) => cell.innerText.replace(/\u00a0/g, ' ').trim())));
	return rows.filter((row) => row.length === head.length && row.some(Boolean))
		// Two columns can have the same head, and the first one is meant.
		.map((row) => Object.fromEntries(row.map((cell, i) => [head[i], cell] as const).reverse()));
}

const DAYS = '월화수목금토일';

/** Reads "화,목 12:00~13:15 [J118]" and "금 19:30~21:30 / 토 10:00~17:40", in the order of the week. */
export function parseTimes(text: string): TimeSlot[] {
	return [...text.matchAll(/([월화수목금토일](?:,\s*[월화수목금토일])*)\s*(\d\d):(\d\d)\s*~\s*(\d\d):(\d\d)/g)].flatMap(([, days, ...clock]) => {
		const [sh, sm, eh, em] = clock.map(Number);
		return days.split(/,\s*/).map((day) => ({ date: DAYS.indexOf(day), sh, sm, eh, em }));
	}).sort((a, b) => a.date - b.date || a.sh - b.sh || a.sm - b.sm);
}

/** One room per line, each once, with the name of its building. */
export function parseRooms(text: string, locale: Locale): string | null {
	const rooms = [...text.matchAll(/\[([^\]]+)\]/g)].map(([, room]) => room.trim()).filter(Boolean);
	return [...new Set(rooms)].map((room) => namedPlace(room, locale)).join('\n') || null;
}

/** "정다샘, 오준호" are two, and "Kim, Jee Won" is one. */
export function parseProfessors(text: string): string[] {
	const names = /[가-힣]/.test(text) ? text.split(',') : [text];
	return names.map((name) => clean(name)).filter(Boolean);
}

const clean = (text: string) => text.replace(/\s+/g, ' ').trim();
const ORDINALS = ['', '1st', '2nd', '3rd', '4th'];

/** The years a course is recommended for: "1-4학년" is "1st–4th year" in English. */
export function yearsOf(text: string, locale: Locale): string {
	const years = clean(text);
	return locale === 'en' ? years.replace(/^([1-4])(?:-([1-4]))?학년$/, (_, from, to) => `${ORDINALS[from]}${to ? `–${ORDINALS[to]}` : ''} year`) : years;
}

/**
 * Both catalogs of a term. The list is only in Korean, so that is what the English one has too, except for the
 * years and the buildings with an English name. `numbers` are those of the departments, which go on with every
 * new one, as timetables and links are saved with them.
 */
export function toCatalogs(rows: Row[], numbers: Record<string, number>, version: number, term = ''): Record<Locale, Catalog> {
	for (const name of [...new Set(rows.map((row) => clean(row['학과'])))].sort()) {
		if (name) numbers[name] ??= Math.max(0, ...Object.values(numbers)) + 1;
	}
	const convert = (locale: Locale): Catalog => {
		const deptMap: Record<string, string> = {};
		const data = rows.map((row): Lecture => {
			const name = clean(row['학과']);
			const dept = numbers[name];
			if (dept !== undefined) deptMap[dept] = name;
			const type = yearsOf(row['권장학년'], locale);
			const prof = parseProfessors(row['교수진']);
			const content = sogangPlans[term]?.[row['과목번호'] + '-' + row['분반']];
			return {
				title: clean(row['과목명']),
				...(type && { type }),
				code: row['과목번호'],
				group: row['분반'],
				...(dept !== undefined && { dept }),
				...(prof.length && { prof }),
				...(content && content.title === row['과목명'] && content.teacher === row['교수진'] && { plan: content.plan }),
				where: parseRooms(row['수업시간/강의실'], locale),
				time: parseTimes(row['수업시간/강의실']),
				credit: Number(row['학점']) || 0
			};
		});
		return { data, version, deptMap };
	};
	return { ko: convert('ko'), en: convert('en') };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [terms = '', folder = 'node_modules/.cache/sogang'] = process.argv.slice(2);
	const departments = 'src/schools/sogang/departments.json';
	const numbers: Record<string, number> = existsSync(departments) ? JSON.parse(readFileSync(departments, 'utf8')) : {};
	const wanted = terms.split(',').filter(Boolean).sort();
	mkdirSync(folder, { recursive: true });
	const fileOf = (term: string) => join(folder, `courses_${term}.json`);
	// Optional public PDF refresh: node crawler/sogang.ts 2026_3 [folder] --plans=10
	const limit = Number(process.argv.find((arg) => arg.startsWith('--plans='))?.split('=')[1] ?? 0);
	const missing = wanted.filter((term) => !existsSync(fileOf(term)) || limit > 0);
	if (missing.length) {
		// The server leaves out its intermediate certificate.
		const browser = await openBrowser('sogang.ac.kr', readFileSync(new URL('./sectigo-ov-r36.pem', import.meta.url), 'utf8'));
		try {
			for (const term of missing) {
				const rows = await browser.visit(`Sogang ${term}`, async (page) => {
					const rows = await search(page, term);
					if (limit > 0) await refreshSogang(page, term, rows, limit);
					return rows.map(toRow);
				});
				if (!existsSync(fileOf(term))) writeFileSync(fileOf(term), JSON.stringify(rows));
			}
		} finally {
			await browser.close();
		}
	}
	const saved: string[] = [];
	for (const term of wanted) {
		const file = fileOf(term);
		const rows: Row[] = JSON.parse(readFileSync(file, 'utf8'));
		const catalogs = toCatalogs(rows, numbers, Math.round(statSync(file).mtimeMs), term);
		const { data } = catalogs.ko;
		const timed = data.filter(({ time }) => time.length).length;
		if (timed < data.length / 2 || !data.length) {
			console.log(`${term}: not published, ${timed} of ${data.length} courses have a time`);
			continue;
		}
		for (const locale of ['ko', 'en'] as const) {
			mkdirSync(`static/sogang/${locale}`, { recursive: true });
			writeFileSync(`static/sogang/${locale}/result_${term}.json`, JSON.stringify(catalogs[locale]));
		}
		console.log(`${term}: ${data.length} courses, ${timed} with a time, ${data.filter(({ where }) => where).length} with a room`);
		saved.push(term);
	}
	if (!saved.length) throw new Error('No courses');
	writeFileSync(departments, JSON.stringify(numbers, null, '\t') + '\n');
	addTerms('sogang', saved);
}
