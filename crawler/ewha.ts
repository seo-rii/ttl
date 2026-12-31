/**
 * Ewha's public undergraduate timetable, https://www.ewha.ac.kr/ewha/bachelor/timetable.do
 * `node crawler/ewha.ts 2026_1,2026_2,2026_3,2026_4 [folder]`. Playwright is needed only for uncached terms.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Locale } from '../src/lib/core/preferences.ts';
import { parseTermKey } from '../src/lib/core/terms.ts';
import type { Catalog, Lecture, TimeSlot } from '../src/lib/core/types.ts';
import { namedPlace } from '../src/schools/ewha/places.ts';
import { ENGLISH, TYPES } from '../src/schools/ewha/short.ts';
import { openBrowser, PATIENCE } from './browser.ts';
import { addTerms } from './semesters.ts';
import { loadMidterms } from './ewha-exams.ts';
import { applyEwhaPlans, ewhaPlans, readEwhaReports } from './ewha-plans.ts';

const PAGE = 'https://eureka.ewha.ac.kr/eureka/my/public.do?pgId=';
const PAGES = { ko: 'P531005519', en: 'P531005520' };
const TERMS = {
	ko: ['', '1학기', '여름계절1차', '2학기', '겨울계절1차'],
	en: ['', '1st semester', 'Summer-1', '2nd semester', 'Winter-1']
};
const KINDS = ['교양', '비사대교직', '전공선택(교직)', '대학기초', '전공기초', '전공', '연계/융합전공', '학점교환'];

/** The English page gives titles of English-taught courses under the same column name. No notes or staff IDs. */
const TITLE = ['SUBJECT_CD', 'CLASS_NUM', 'SUBJECT_NM_KOR'] as const;
const FIELDS = [...TITLE, 'ISU_CD_NM', 'CURRI_AREA_NM', 'CLS_MAJ_CD_NM', 'PROF_HNAME', 'CREDIT', 'SISU', 'DAY_CD_E',
	'HOUR1_E', 'ROOM_NM_E', 'LECTURE_TYPE', 'TOT_PERSON'] as const;
type Title = Record<(typeof TITLE)[number], string>;
export type Row = Record<(typeof FIELDS)[number], string>;

/** Selects a term and each course classification, and reads the table (including its rows outside the viewport). */
async function search(page: any, term: string, locale: Locale, reportsFor?: Lecture[]) {
	const { year, term: part } = parseTermKey(term);
	const choose = async (field: string, label: string) => {
		const input = page.locator(`[id$="${field}_comboedit_input"]`);
		if ((await input.inputValue()).trim() === label) return true;
		await input.click();
		const choice = page.getByText(label, { exact: true }).last();
		if (!(await choice.count())) return false;
		await choice.click();
		await page.waitForTimeout(550);
		if ((await input.inputValue()).trim() !== label) throw new Error(`The course list did not select ${label}`);
		return true;
	};
	await page.goto(PAGE + PAGES[locale], { waitUntil: 'domcontentloaded', timeout: PATIENCE });
	// Nexacro renders the fields before it has populated the choices and can keep loading assets afterwards.
	await page.waitForFunction(() => {
		const value = (field: string) => document.querySelector<HTMLInputElement>(`[id$="${field}_comboedit_input"]`)?.value;
		return value('cbbYearTermCd') && value('cbbViewKindCd');
	}, null, { timeout: PATIENCE });
	if (!await choose('cbbYearTermCd', `${year} - ${TERMS[locale][part]}`)) return null;

	// Only the Korean list requires a filter. 연계/융합전공 includes sections listed under other classifications too.
	const rows: Record<string, string>[] = [];
	for (const kind of locale === 'ko' ? KINDS : ['All']) {
		if (!await choose('cbbViewKindCd', kind)) throw new Error(`Missing course classification: ${kind}`);
		const done = page.waitForResponse((response: any) => response.url().includes('cmmController.do')
			&& response.request().method() === 'POST', { timeout: PATIENCE });
		await page.getByText(locale === 'ko' ? '조회' : 'Search', { exact: true }).click();
		await (await done).finished();
		await page.waitForTimeout(1200);
		if (reportsFor) {
			const count = await readEwhaReports(page, term, reportsFor);
			if (!count) throw new Error('No public Ewha reports for ' + term);
			writeFileSync('crawler/ewha-plans.json', JSON.stringify(ewhaPlans, null, '\t') + '\n');
			console.log(term + ': ' + count + ' public Ewha plans');
			return rows;
		}
		const found = await page.evaluate((fields: readonly string[]) => {
			const list = (window as any).application.mainframe.VFrameSet.WorkFrame.Child_.form.div_Work.grxMain.getBindDataset();
			for (const name of fields) if (!list.getColumnInfo(name)) throw new Error(`Missing column: ${name}`);
			return Array.from({ length: list.getRowCount() }, (_, i) =>
				Object.fromEntries(fields.map((name) => [name, String(list.getColumn(i, name) ?? '').trim()])));
		}, locale === 'ko' ? FIELDS : TITLE);
		rows.push(...found);
	}
	return rows;
}

const lines = (value: string) => value.trim().split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
const DAYS = '월화수목금토일';
const slot = (date: number, start: number, end: number): TimeSlot => ({
	date, sh: Math.floor(start / 60), sm: start % 60, eh: Math.floor(end / 60), em: end % 60
});

/**
 * A weekday per line with the first and last period, both inclusive. Summer and winter instead say 전체 and
 * give contact hours separate from credits. See the two 2026 registration guides (수업시간, p. 2).
 * https://www.ewha.ac.kr/ewha/news/notice.do?articleNo=362424&attachNo=348999&mode=download
 * https://cmsguide.ewha.ac.kr/socio30/notice/under-notice.do?articleNo=801867&attachNo=527094&mode=download
 */
export function parseTimes(row: Pick<Row, 'DAY_CD_E' | 'HOUR1_E' | 'SISU'>, part: number): TimeSlot[] {
	const days = lines(row.DAY_CD_E), hours = lines(row.HOUR1_E);
	if (hours.length !== days.length) throw new Error('Different numbers of days and periods');
	const slots = new Map<string, TimeSlot>();
	for (const [i, day] of days.entries()) {
		const [, from, to] = /^(\d+)~(\d+)$/.exec(hours[i]) ?? [];
		const first = Number(from), last = Number(to);
		const short = part === 2 || part === 4;
		if (!(first >= 1 && first <= last && last <= (short ? 2 : 10)) || (short && first !== last)) {
			throw new Error(`Unknown period: ${hours[i]}`);
		}
		const dates = short && day === '전체' ? (part === 2 ? '월화수목' : '월화수목금') : day;
		if (!/^[월화수목금토일]+$/.test(dates)) throw new Error(`Unknown weekday: ${day}`);
		const start = short ? (first === 1 ? 540 : 750) : 480 + (first - 1) * 90;
		// Two hours are 100 minutes, three are 150 plus a break. If no duration is listed, reserve the full period.
		const duration = Number(row.SISU) || 3;
		const end = short ? start + Math.min(3, duration) * 50 + (duration > 2 ? 15 : 0) : 480 + (last - 1) * 90 + 75;
		for (const date of dates) slots.set(`${date}-${start}-${end}`, slot(DAYS.indexOf(date), start, end));
	}
	return [...slots.values()].sort((a, b) => a.date - b.date || a.sh - b.sh || a.sm - b.sm);
}

const AREAS: Record<string, string> = {
	사고와표현: 'Thinking and Expression', 글로벌의사소통: 'Global Communication', 이화진선미: 'Truth, Goodness and Beauty',
	컴퓨팅과수리적사고: 'Computing and Mathematical Thinking', 자유선택: 'Free Choice', 미래설계: 'Future Planning',
	문학과언어: 'Literature and Language', 예술과표현: 'Art and Expression', 역사와철학: 'History and Philosophy',
	인간과사회: 'Humanity and Society', 과학과기술: 'Science and Technology', 창의와도전: 'Creativity and Challenge'
};

export function typeOf(row: Pick<Row, 'ISU_CD_NM' | 'CURRI_AREA_NM'>, locale: Locale): string {
	const { ISU_CD_NM: kind, CURRI_AREA_NM: field } = row;
	if (kind !== '교양') {
		const name = kind ? TYPES[kind] ?? kind : '학점교환';
		return locale === 'en' ? ENGLISH[name] ?? name : name;
	}
	const [, category = '기초교양', area = field] = /^(.+교양)\((.+)\)$/.exec(field) ?? [];
	const name = locale === 'ko' ? category : ENGLISH[category] ?? category;
	return area ? `${name}(${locale === 'ko' ? area : AREAS[area] ?? area})` : name;
}

const key = (row: Title) => `${row.SUBJECT_CD}/${row.CLASS_NUM}`;

/** Both languages share the order of sections and the persistent department numbers used by saved timetables. */
export function toCatalogs(rows: Row[], titles: Title[], numbers: Record<string, number>, part: number, version: number): Record<Locale, Catalog> {
	const english = new Map(titles.map((row) => [key(row), row.SUBJECT_NM_KOR]));
	const unique = new Map<string, Row>();
	for (const row of rows) {
		if (!row.SUBJECT_CD || !row.CLASS_NUM || !row.SUBJECT_NM_KOR) throw new Error('A course has no code, section or title');
		// Some exchange courses have a department under 연계/융합전공 but none under 학점교환.
		if (!unique.has(key(row)) || !unique.get(key(row))!.CLS_MAJ_CD_NM) unique.set(key(row), row);
	}
	const sections = [...unique.values()];
	for (const name of [...new Set(sections.map((row) => row.CLS_MAJ_CD_NM))].sort()) {
		if (name) numbers[name] ??= Math.max(0, ...Object.values(numbers)) + 1;
	}
	const convert = (locale: Locale): Catalog => {
		const deptMap: Record<string, string> = {};
		const data = sections.map((row): Lecture => {
			const dept = numbers[row.CLS_MAJ_CD_NM];
			if (dept !== undefined) deptMap[dept] = row.CLS_MAJ_CD_NM;
			const prof = lines(row.PROF_HNAME).map((name) => name.replace(/\/$/, '').trim()).filter(Boolean);
			const rooms = [...new Set(lines(row.ROOM_NM_E))].map((room) => namedPlace(room, locale));
			if (!rooms.length && row.LECTURE_TYPE === '원격수업') rooms.push(locale === 'ko' ? '원격수업' : 'Online');
			return {
				title: (locale === 'en' && english.get(key(row))) || row.SUBJECT_NM_KOR,
				type: typeOf(row, locale),
				code: row.SUBJECT_CD,
				group: row.CLASS_NUM,
				...(dept !== undefined && { dept }),
				...(prof.length && { prof }),
				where: rooms.join('\n') || null,
				time: parseTimes(row, part),
				credit: Number(row.CREDIT) || 0,
				...(Number(row.TOT_PERSON) > 0 && { cap: Number(row.TOT_PERSON) })
			};
		});
		return { data, version, deptMap };
	};
	return { ko: convert('ko'), en: convert('en') };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [terms = '', folder = 'node_modules/.cache/ewha'] = process.argv.slice(2);
	const departments = 'src/schools/ewha/departments.json';
	const numbers: Record<string, number> = existsSync(departments) ? JSON.parse(readFileSync(departments, 'utf8')) : {};
	const wanted = [...new Set(terms.split(',').filter(Boolean))].sort();
	mkdirSync(folder, { recursive: true });
	const saved: string[] = [];
	let browser: Awaited<ReturnType<typeof openBrowser>> | undefined;
	try {
		for (const term of wanted) {
			const { term: part } = parseTermKey(term);
			const file = join(folder, `courses_${term}.json`);
			if (!existsSync(file)) {
				browser ??= await openBrowser('ewha.ac.kr');
				const rows = await browser.visit(`Ewha ${term}`, (page) => search(page, term, 'ko'));
				if (!rows?.length) {
					console.log(`${term}: not published`);
					continue;
				}
				const titles = await browser.visit(`Ewha ${term} English`, (page) => search(page, term, 'en'));
				writeFileSync(file, JSON.stringify({ rows, titles: titles ?? [] }));
			}
			const { rows, titles } = JSON.parse(readFileSync(file, 'utf8'));
			const catalogs = toCatalogs(rows, titles, numbers, part, Math.round(statSync(file).mtimeMs));
			// The optional refresh reads the available reports in the visible 교양 page.
			if (process.argv.includes('--plans') && part % 2) {
				browser ??= await openBrowser('ewha.ac.kr');
				await browser.visit('Ewha plans ' + term, (page) => search(page, term, 'ko', catalogs.ko.data));
			}
			applyEwhaPlans(catalogs, term);
			await loadMidterms(catalogs, term, folder);
			const { data } = catalogs.ko;
			const timed = data.filter(({ time }) => time.length).length;
			if (!data.length || timed < data.length / 2) {
				console.log(`${term}: not published, ${timed} of ${data.length} sections have times`);
				continue;
			}
			for (const locale of ['ko', 'en'] as const) {
				mkdirSync(`static/ewha/${locale}`, { recursive: true });
				writeFileSync(`static/ewha/${locale}/result_${term}.json`, JSON.stringify(catalogs[locale]));
			}
			console.log(`${term}: ${data.length} sections, ${timed} with times, ${titles.length} English titles`);
			saved.push(term);
		}
	} finally {
		await browser?.close();
	}
	if (!saved.length) throw new Error('No courses');
	writeFileSync(departments, JSON.stringify(numbers, null, '\t') + '\n');
	addTerms('ewha', saved);
}
