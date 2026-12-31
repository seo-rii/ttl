/**
 * Saves the catalogs of Seoul National University from its public course search, without signing in:
 * `node crawler/snu.ts 2026_3,2027_1 [folder]`. The downloaded sheets are kept in the folder, and read
 * from there if they are in it. A term without courses is not published yet and left out.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { read, utils } from 'xlsx';
import type { Locale } from '../src/lib/core/preferences.ts';
import { parseTermKey } from '../src/lib/core/terms.ts';
import type { Catalog, Lecture, TimeSlot } from '../src/lib/core/types.ts';
import { request } from './retry.ts';
import { addTerms } from './semesters.ts';
import { snuPlan } from './snu-plans.ts';

const SITE = 'https://sugang.snu.ac.kr/';
const HEADERS = { 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36' };
const TERMS = ['', 'U000200001U000300001', 'U000200001U000300002', 'U000200002U000300001', 'U000200002U000300002'];
const FILTERS = ('srchBdNo srchCamp srchOpenSbjtFldCd srchCptnCorsFg srchExcept srchGenrlRemoteLtYn srchIsEngSbjt srchIsPendingCourse '
	+ 'srchLsnProgType srchMrksApprMthdChgPosbYn srchMrksGvMthd srchOpenUpDeptCd srchOpenMjCd srchOpenPntMax srchOpenPntMin srchOpenSbjtDayNm '
	+ 'srchOpenSbjtNm srchOpenSbjtTm srchOpenSbjtTmNm srchOpenShyr srchOpenSubmattCorsFg srchOpenDeptCd srchOpenUpSbjtFldCd srchProfNm '
	+ 'srchSbjtCd srchSbjtNm srchTlsnAplyCapaCntMax srchTlsnAplyCapaCntMin srchTlsnRcntMax srchTlsnRcntMin '
	+ Array.from({ length: 9 }, (_, i) => `srchOpenSubmattFgCd${i + 1}`).join(' ')).split(' ');

async function download(term: string, locale: Locale): Promise<Uint8Array<ArrayBuffer>> {
	const { year, term: part } = parseTermKey(term);
	const main = await request(`SNU ${term} ${locale}`, `${SITE}sugang/co/co010.action`, { headers: { ...HEADERS, referer: SITE } });
	const cookie = main.headers.getSetCookie().map((entry) => entry.split(';')[0]).join('; ');
	await main.arrayBuffer();
	const query = new URLSearchParams({
		workType: 'EX', srchCurrPage: '1', srchPageSize: '9999', srchLanguage: locale, srchOpenSchyy: String(year), srchOpenShtm: TERMS[part], seeMore: '더보기',
		...Object.fromEntries(FILTERS.map((name) => [name, '']))
	});
	const response = await request(`SNU ${term} ${locale}`, `${SITE}sugang/cc/cc100InterfaceExcel.action?${query}`, {
		headers: { ...HEADERS, cookie, referer: `${SITE}sugang/cc/cc100InterfaceSrch.action` }
	});
	return new Uint8Array(await response.arrayBuffer());
}

/** The columns of the sheet, which are the same in both languages. */
const COLUMN = { type: 0, college: 1, dept: 2, code: 5, group: 6, title: 7, topic: 8, credit: 9, time: 12, room: 14, prof: 15, seats: 19, applied: 20, language: 22, state: 23 };
const COLUMNS = 24;

/** Research for a thesis has a section for every professor, and neither a time nor a place. */
const THESIS = '논문';
/** Courses that too few students took. */
const CANCELLED = '폐강대상';

const DAYS: Record<string, number> = { 월: 0, 화: 1, 수: 2, 목: 3, 금: 4, 토: 5, 일: 6, MON: 0, TUE: 1, WED: 2, THU: 3, FRI: 4, SAT: 5, SUN: 6 };

/** Reads "월(10:30~12:20)/수(10:30~12:20)". */
export function parseTimes(text: string): TimeSlot[] {
	return [...text.matchAll(/([월화수목금토일]|[A-Z][A-Za-z]{2})[a-z]*\.?\s*\((\d\d):(\d\d)~(\d\d):(\d\d)\)/g)].flatMap(([, day, ...clock]) => {
		const date = DAYS[day.toUpperCase()];
		const [sh, sm, eh, em] = clock.map(Number);
		return date === undefined ? [] : [{ date, sh, sm, eh, em }];
	});
}

/** The marks of rooms on the campuses in Seoul's Yeongeon-dong and in Pyeongchang. */
const CAMPUSES: Record<Locale, Record<string, string>> = { ko: { '#': '연건 ', '*': '평창 ' }, en: { '#': 'Yeongeon ', '*': 'Pyeongchang ' } };

/** The rooms of all meetings, one per line: "26-B101(무선랜제공)/26-B101(무선랜제공)" is only one. "(무선랜제공)" is about its Wi-Fi. */
export function parseRooms(text: string, locale: Locale): string | null {
	const rooms = text.split('/')
		.map((room) => room.replace(/\([^()]*\)/g, '').replace(/-+/g, '-').trim().replace(/^[#*]/, (mark) => CAMPUSES[locale][mark]))
		.filter(Boolean);
	return [...new Set(rooms)].join('\n') || null;
}

/** The rows of a sheet below its headings, each with as many cells as it has columns. */
export function readRows(sheet: Uint8Array): string[][] {
	const book = read(sheet);
	const rows = utils.sheet_to_json<string[]>(book.Sheets[book.SheetNames[0]], { header: 1, raw: false, defval: '' });
	const headings = rows.findIndex((row) => row.filter(Boolean).length >= COLUMNS - 1);
	if (headings < 0 || rows[headings].length !== COLUMNS) throw new Error(`The columns are not those of a catalog: ${rows[headings]}`);
	return rows.slice(headings + 1).map((row) => row.map((cell) => String(cell).trim())).filter((row) => row[COLUMN.code]);
}

const sectionOf = (row: string[]) => `${row[COLUMN.code]} ${row[COLUMN.group]}`;
const deptOf = (row: string[]) => (row[COLUMN.dept] || row[COLUMN.college]).replace(/\s+/g, ' ');

// The common exam notice linked in snu/exams.json covers these courses only.
// Keep to the Korean-taught sections of the published fall roster. English
// lectures (math 028, statistics 012 and physics 008) may sit separately.
export function commonExams(term: string, code: string, group: string): Lecture['examTimes'] {
	if (term !== '2026_3' || !/^\d{3}$/.test(group) || group === '000') return;
	const n = Number(group);
	const sitting = (on: string, sh: number, eh = sh + 2, em = 0): TimeSlot[] => [{
		on, date: (new Date(on).getUTCDay() + 6) % 7, sh, sm: 0, eh, em
	}];
	if (code === 'F11.101' && n <= 78) return { final: sitting('2026-12-05', 10) };
	// The department revised the exam hours on August 3, after the June 17 general notice.
	// https://web.math.snu.ac.kr/board/index.php?mid=ta2_L03 (also ta2_L07 and ta2_L11).
	// The department's section list omits 100. Life science has its own 2-hour exams (ta2_308).
	if ((code === 'F31.105' && n <= 27 && n !== 11 && n !== 24)
		|| ((code === 'F31.107' || code === 'F31.110') && n <= 3)) {
		return { midterm: sitting('2026-10-17', 13, 14, 45), final: sitting('2026-12-12', 13, 15, 15) };
	}
	if ((code === 'F31.105' && n === 100) || (code === 'F31.112' && n <= 5)) {
		return { midterm: sitting('2026-10-17', 13), final: sitting('2026-12-12', 13) };
	}
	if ((code === 'F32.102' && n <= 11) || (code === 'F32.103' && n === 1)) {
		return { midterm: sitting('2026-10-24', 16), final: sitting('2026-12-05', 16) };
	}
	if (code === 'F33.107' && n <= 11 && n !== 8) {
		return { midterm: sitting('2026-10-23', 19), final: sitting('2026-12-11', 19) };
	}
}

/**
 * Both catalogs of a term. `numbers` are those of the departments by their Korean name, which go on
 * with every new one, as timetables and links are saved with them.
 */
export function toCatalogs(sheets: Record<Locale, string[][]>, numbers: Record<string, number>, version: number, term = ''): Record<Locale, Catalog> {
	const korean = new Map(sheets.ko.map((row) => [sectionOf(row), row]));
	for (const name of [...new Set(sheets.ko.map(deptOf))].sort()) {
		if (name) numbers[name] ??= Math.max(0, ...Object.values(numbers)) + 1;
	}
	const convert = (rows: string[][], locale: Locale): Catalog => {
		const deptMap: Record<string, string> = {};
		const data = rows.flatMap((row): Lecture[] => {
			const original = korean.get(sectionOf(row));
			if (!original || original[COLUMN.type] === THESIS || original[COLUMN.state] === CANCELLED) return [];
			const dept = numbers[deptOf(original)];
			if (dept !== undefined) deptMap[dept] ??= deptOf(row);
			const { [COLUMN.topic]: topic, [COLUMN.prof]: prof } = row;
			const plan = term && snuPlan(term, original[COLUMN.code], original[COLUMN.group], original[COLUMN.title], original[COLUMN.prof]);
			const examTimes = original[COLUMN.language] === '한국어' ? commonExams(term, row[COLUMN.code], row[COLUMN.group]) : undefined;
			return [{
				title: topic ? `${row[COLUMN.title]}: ${topic}` : row[COLUMN.title],
				type: row[COLUMN.type],
				code: row[COLUMN.code],
				group: row[COLUMN.group],
				...(dept !== undefined && { dept }),
				...(prof && { prof: [prof] }),
				where: parseRooms(original[COLUMN.room], locale),
				time: parseTimes(original[COLUMN.time]),
				credit: Number(row[COLUMN.credit]) || 0,
				cap: parseInt(row[COLUMN.seats]) || 0,
				reg: parseInt(row[COLUMN.applied]) || 0,
				...(plan && { plan }),
				...(examTimes && { examTimes })
			}];
		});
		return { data, version, deptMap };
	};
	return { ko: convert(sheets.ko, 'ko'), en: convert(sheets.en, 'en') };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [terms = '', folder = 'node_modules/.cache/snu'] = process.argv.slice(2);
	mkdirSync(folder, { recursive: true });
	const fileOf = (term: string, locale: Locale) => join(folder, `courses_${term}_${locale}.xls`);
	const sheet = async (term: string, locale: Locale) => {
		const file = fileOf(term, locale);
		if (!existsSync(file)) writeFileSync(file, await download(term, locale));
		return readRows(new Uint8Array(readFileSync(file)));
	};
	const departments = 'src/schools/snu/departments.json';
	const numbers: Record<string, number> = existsSync(departments) ? JSON.parse(readFileSync(departments, 'utf8')) : {};
	const saved: string[] = [];
	for (const term of terms.split(',').filter(Boolean).sort()) {
		const sheets = { ko: await sheet(term, 'ko'), en: [] as string[][] };
		if (!sheets.ko.length) {
			console.log(`${term}: not published`);
			continue;
		}
		sheets.en = await sheet(term, 'en');
		const catalogs = toCatalogs(sheets, numbers, Math.round(statSync(fileOf(term, 'ko')).mtimeMs), term);
		for (const locale of ['ko', 'en'] as const) {
			mkdirSync(`static/snu/${locale}`, { recursive: true });
			const text = JSON.stringify(catalogs[locale]);
			writeFileSync(`static/snu/${locale}/result_${term}.json`, text);
			console.log(`${term} ${locale}: ${catalogs[locale].data.length} of ${sheets[locale].length} courses, ${(text.length / 1e6).toFixed(1)} MB`);
		}
		saved.push(term);
	}
	if (!saved.length) throw new Error('No courses');
	writeFileSync(departments, JSON.stringify(numbers, null, '\t') + '\n');
	addTerms('snu', saved);
}
