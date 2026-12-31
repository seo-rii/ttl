/**
 * Saves the catalogs of Inha University from its public course lists, without signing in: `node crawler/inha.ts [folder]`.
 * There is one of the current semester, which is asked for each department and each kind of general course, and one of the
 * latest summer or winter term (계절학기), which is a single page. `node crawler/inha.ts regular|seasonal [folder]` saves only
 * one of them. What they answer in both languages is kept in the folder, and read from there if it is in it. A run that broke
 * off goes on where it stopped, if that was within a day.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Locale } from '../src/lib/core/preferences.ts';
import type { Catalog, Lecture, TimeSlot } from '../src/lib/core/types.ts';
import { englishPlace } from '../src/schools/inha/places.ts';
import { request } from './retry.ts';
import { addTerms } from './semesters.ts';
import { fillSyllabi, planLimit } from './syllabus-exams.ts';

const SITE = 'https://sugang.inha.ac.kr/sugang/';
const PAGE = `${SITE}SU_51001/Lec_Time_Search.aspx`;
const SEASONAL = `${SITE}SU_54002/S_Lec_Time_Search.aspx`;

/** What is kept of a section, as the list writes it. The remarks are not kept. */
export interface Row {
	/** "ACE1906-001" */
	id: string;
	title: string;
	credit: string;
	type: string;
	/** "월4,5,6,수4,5,6(2북364)" */
	time: string;
	prof: string;
	syllabus?: string;
}

export interface List {
	/** A department and its major, or a kind of general courses. */
	kind: 'dept' | 'etc';
	code: string;
	name: string;
	rows: Row[];
}

const decode = (text: string) => text
	.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
	.replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code))).replace(/&(middot|amp);/g, (_, name) => (name === 'amp' ? '&' : '·'))
	.replace(/\s+/g, ' ').trim();

/** Only the course number's official print actions. Keep the report's own encoded Value exactly as published. */
function printLink(cell: string, id: string) {
	const report = /OpenPrint\('(LecPlan_(?:Syllabus_)?Rpt\.aspx\?Value=(?:[A-Za-z0-9]|%[\da-fA-F]{2})+)'\)/.exec(cell)?.[1];
	if (report) return { syllabus: 'https://sugang.inha.ac.kr/STD/SU_65002/' + report };
	const abeek = /OpenPrintABEEK\('https?:\/\/abeek\.inha\.ac\.kr\/(ReportCurrinfo\.aspx\?yearterm=\d{5}&haksu_no=(\w+)&bunban=(\w+))'\)/
		.exec(cell.replaceAll('&amp;', '&'));
	if (abeek && abeek[2] + '-' + abeek[3] === id) return { syllabus: 'https://abeek.inha.ac.kr/' + abeek[1] };
	return {};
}

const cellsOf = (html: string) => [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)]
	.map(([, row]) => [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(([, cell]) => cell));

/** The sections in a table of the list. */
export function parseRows(html: string): Row[] {
	return cellsOf(html).flatMap((raw) => {
		const cells = raw.map(decode);
		if (cells.length < 13 || !/^\w+-\w+$/.test(cells[0])) return [];
		const [id, , title, , credit, type, time, prof] = cells;
		return [{ id, title, credit, type, time, prof, ...printLink(raw[0], id) }];
	});
}

/** "2026_3" for "2026 학년도 2학기" or "2026 Fall/Winter Semester" above the table. */
export function parseTerm(html: string): string | null {
	const [, year, part] = /(20\d\d)\s*(?:학년도)?\s*([12]\s*학기|Spring|Fall)/.exec(decode(html.replace(/<(script|select)[\s\S]*?<\/\1>/g, ''))) ?? [];
	return year ? `${year}_${/^(?:1|Spring)/.test(part) ? 1 : 3}` : null;
}

/** The sections in the list of a summer or winter term, each with its major or kind of general course. */
export function parseSeasonalRows(html: string): { major: string; row: Row }[] {
	return cellsOf(html).flatMap((raw) => {
		const cells = raw.map(decode);
		if (cells.length < 10 || !/^\w+-\w+$/.test(cells[1])) return [];
		const [major, id, , title, credit, type, time, prof] = cells;
		return [{ major, row: { id, title, credit, type: SEASONAL_TYPES[type] ?? type, time, prof, ...printLink(raw[1], id) } }];
	});
}

/** The types of the English one, as the list of the semester writes them. */
const SEASONAL_TYPES: Record<string, string> = {
	'GE-R': 'General Education-Required',
	'GE-E': 'General Education-Elective',
	'M-R': 'Major-Required',
	'M-E': 'Major-Elective',
	'M-F': 'Major-Foundation'
};

/** "2026_4" for "2026 학년도 동계 계절학기" or "Winter Session Course Schedule for 2026" above the table. */
export function parseSeasonalTerm(html: string): string | null {
	const text = decode(html.replace(/<(script|select)[\s\S]*?<\/\1>/g, ''));
	const [, year, part] = /(20\d\d)\s*학년도\s*(하계|동계)/.exec(text) ?? [];
	const [, season, of] = /(Summer|Winter) Session Course Schedule for (20\d\d)/.exec(text) ?? [];
	return year ? `${year}_${part === '하계' ? 2 : 4}` : of ? `${of}_${season === 'Summer' ? 2 : 4}` : null;
}

/** What the list of a semester can be asked for. */
type Option = Pick<List, 'kind' | 'code' | 'name'>;

/**
 * The rows of a summer or winter term in lists like those of a semester: "수학" is that of "수학과 / 수학". What is none of
 * its majors or kinds is a list of its own.
 */
export function seasonalLists(rows: { major: string; row: Row }[], options: Option[]): List[] {
	const lists = new Map<string, List>();
	for (const { major, row } of rows) {
		const option = options.find(({ kind, name }) => (kind === 'dept' ? name.split(' / ')[1] : name) === major) ?? { kind: 'etc', code: major, name: major };
		if (!lists.has(major)) lists.set(major, { ...option, rows: [] });
		lists.get(major)!.rows.push(row);
	}
	return [...lists.values()];
}

/** The English lists have the code of the Korean ones with the same sections. */
export function withCodesOf(korean: List[], english: List[]): List[] {
	const codes = new Map(korean.flatMap(({ kind, code, rows }) => rows.map(({ id }) => [id, { kind, code }] as const)));
	return english.map((list) => ({ ...list, ...codes.get(list.rows[0].id) }));
}

const DAY = 86_400_000;

/** Saves the lists of a term in a file of the folder, whose name has the term. */
async function download(locale: Locale, seasonal: boolean, folder: string): Promise<{ term: string; file: string; lists: List[] }> {
	const cookies = new Map<string, string>();
	const ask = async (url: string, form?: Record<string, string>) => {
		await new Promise((resolve) => setTimeout(resolve, 700));
		const response = await request(url, url, {
			headers: { 'user-agent': 'course-catalog-script', cookie: [...cookies].map((pair) => pair.join('=')).join('; ') },
			...(form && { method: 'POST', body: new URLSearchParams(form) })
		});
		for (const entry of response.headers.getSetCookie()) {
			const [, name, value] = /^([^=]+)=([^;]*)/.exec(entry) ?? [];
			if (name) cookies.set(name, value);
		}
		return response.text();
	};
	const attribute = (tag: string, name: string) => decode(new RegExp(`${name}="([^"]*)"`).exec(tag)?.[1] ?? '');
	const hidden = (html: string) => Object.fromEntries([...html.matchAll(/<input[^>]*type="hidden"[^>]*>/g)].map(([tag]) => [attribute(tag, 'name'), attribute(tag, 'value')]));
	const options = (html: string, name: string) => {
		const [select = ''] = new RegExp(`<select[^>]*name="${name}"[\\s\\S]*?</select>`).exec(html) ?? [];
		return [...select.matchAll(/<option[^>]*value="([^"]*)"[^>]*>([^<]*)/g)].map(([, code, text]) => ({ code, name: decode(text) }));
	};

	if (locale === 'en') {
		// The language is kept with the session.
		const head = `${SITE}Head.aspx`;
		await ask(head, { ...hidden(await ask(head)), btnChange: 'ENGLISH' });
	}
	const page = await ask(PAGE);
	const asked = { ...hidden(page), rdoKwamokGubun: '99' };
	const departments = options(page, 'ddlDept'), kinds = options(page, 'ddlKita');
	const list = seasonal ? await ask(SEASONAL) : page;
	const term = seasonal ? parseSeasonalTerm(list) : parseTerm(list);
	if (!term || !departments.length || !kinds.length) throw new Error('The course list looks different');
	const save = (lists: List[]) => {
		const file = join(folder, `courses_${term}_${locale}.json`);
		writeFileSync(file, JSON.stringify({ lists }));
		return { term, file, lists };
	};

	if (seasonal) {
		const named = [...departments.map((option) => ({ kind: 'dept' as const, ...option })), ...kinds.map((option) => ({ kind: 'etc' as const, ...option }))];
		return save(seasonalLists(parseSeasonalRows(list), named));
	}
	// Each list so far, one per line. The current semester has more than a hundred in each language.
	const begun = join(folder, `begun_${term}_${locale}.jsonl`);
	if (existsSync(begun) && Date.now() - statSync(begun).mtimeMs > DAY) rmSync(begun);
	const lists: List[] = existsSync(begun) ? readFileSync(begun, 'utf8').trim().split('\n').map((line) => JSON.parse(line)) : [];
	const add = async (option: Option, form: Record<string, string>) => {
		if (lists.some(({ kind, code }) => kind === option.kind && code === option.code)) return;
		const list = { ...option, rows: parseRows(await ask(PAGE, { ...asked, ...form })) };
		appendFileSync(begun, JSON.stringify(list) + '\n');
		lists.push(list);
	};
	for (const { code, name } of departments) {
		await add({ kind: 'dept', code, name }, { ddlDept: code, ddlKita: kinds[0].code, ibtnSearch1: '조회' });
	}
	for (const { code, name } of kinds) {
		await add({ kind: 'etc', code, name }, { ddlDept: departments[0].code, ddlKita: code, ibtnSearch2: '조회' });
	}
	const saved = save(lists);
	rmSync(begun, { force: true });
	return saved;
}

const DAYS = '월화수목금토일';

/**
 * Period 1 begins at 9:00, and each takes half an hour. The list says so for 24 of them. A few classes go on
 * after that, and are taken to do so in half hours as well, until midnight.
 */
const FIRST = 540;
const LENGTH = 30;
const MIDNIGHT = 1440;

/** "화4,5,6(60주년-107) /목4,5,6(1-041)": periods and a room, for each room. */
const meetings = (text: string) => text.split(/\s+\//).map((part) => /^([^(]*)(?:\((.*)\))?$/.exec(part.trim())).filter((match) => match !== null);

/** Periods in a row are one class. "월~목1,2" is on each day until Thursday. The 셀 and 웹 of online lectures are on no day and have no time. */
export function parseTimes(text: string): TimeSlot[] {
	const slots: [date: number, start: number, end: number][] = [];
	const add = (date: number, start: number) => {
		const last = slots.findLast(([on]) => on === date);
		if (last?.[2] === start) last[2] += LENGTH;
		else if (!slots.some(([on, from, to]) => on === date && from <= start && start < to)) slots.push([date, start, start + LENGTH]);
	};
	for (const [, periods] of meetings(text)) {
		let dates: number[] = [];
		for (const [, from, day, number] of periods.matchAll(/(?:(\D)~)?(\D?)(\d+)/g)) {
			if (day && day !== ',') {
				const last = DAYS.indexOf(day), first = from ? DAYS.indexOf(from) : last;
				dates = first < 0 ? [] : Array.from({ length: last - first + 1 }, (_, i) => first + i);
			}
			const start = FIRST + (Number(number) - 1) * LENGTH;
			if (start >= FIRST && start < MIDNIGHT) for (const date of dates) add(date, start);
		}
	}
	return slots.map(([date, start, end]) => ({ date, sh: Math.floor(start / 60), sm: start % 60, eh: Math.floor(end / 60), em: end % 60 }));
}

const ONLINE = '웹강의';

/** The rooms, one per line, and the online part last. The list cuts long ones off: "운동장(트" and "운동장,농" are "운동장". */
export function parseRooms(text: string, locale: Locale): string | null {
	const rooms = [...new Set(meetings(text).map(([, , room = '']) => room.replace(/[(,].*/, '').trim()).filter(Boolean))];
	return [...rooms.filter((room) => room !== ONLINE), ...rooms.filter((room) => room === ONLINE)]
		.map((room) => (locale === 'ko' ? room : room === ONLINE ? 'WEB' : englishPlace(room))).join('\n') || null;
}

/** "기계공학과" for "기계공학과 / 기계공학", and "항공우주공학과 / 항공드론" as it is. */
export function departmentName(name: string): string {
	const [department, major] = name.split(' / ');
	if (!major) return name;
	const own = department.split(' ').at(-1)!;
	const field = (text: string) => text.replace(/(?:학과|학부|과|학)$/, '');
	return field(own) === field(major) ? own : `${department} / ${major}`;
}

/** "Mechanical Engineering" for a department that has one name in Korean. */
function englishName(name: string, single: boolean): string {
	const parts = name.split(/\s*\/(?:\s+|$)/).map((part) => part.trim()).filter(Boolean);
	return single || parts[0] === parts[1] ? parts[0] : parts.join(' / ');
}

/** What says least about whose course it is, unless nothing else does. */
const BROAD = ['E-Learning', '원어강의', '인하공학교육혁신센터'];

/** Each section, with the list that it is in: that of a department, if there is one. */
function sections(lists: List[]): Map<string, { row: Row; list: List }> {
	const found = new Map<string, { row: Row; list: List }>();
	const rank = ({ kind, name }: List) => (kind === 'dept' ? 0 : BROAD.includes(name) ? 2 : 1);
	for (const list of [...lists].sort((a, b) => rank(a) - rank(b))) {
		for (const row of list.rows) if (!found.has(row.id)) found.set(row.id, { row, list });
	}
	return found;
}

/**
 * Both catalogs of a term. `numbers` are those of the departments by their Korean name, which go on
 * with every new one, as timetables and links are saved with them.
 */
export function toCatalogs(lists: Record<Locale, List[]>, numbers: Record<string, number>, version: number): Record<Locale, Catalog> {
	const korean = [...sections(lists.ko).values()].sort((a, b) => (a.row.id < b.row.id ? -1 : 1));
	const english = sections(lists.en);
	const englishLists = new Map(lists.en.map((list) => [list.kind + list.code, list.name]));
	for (const name of [...new Set(korean.map(({ list }) => departmentName(list.name)))].sort()) {
		numbers[name] ??= Math.max(0, ...Object.values(numbers)) + 1;
	}
	const convert = (locale: Locale): Catalog => {
		const deptMap: Record<string, string> = {};
		const data = korean.map(({ row, list }): Lecture => {
			const other = locale === 'en' ? english.get(row.id)?.row : undefined;
			const department = departmentName(list.name), dept = numbers[department];
			const translated = locale === 'en' ? englishLists.get(list.kind + list.code) : undefined;
			// A kind of general courses can have a slash in its name: "Teacher Education/ Military Studies".
			deptMap[dept] = !translated ? department : list.kind === 'dept' ? englishName(translated, !department.includes(' / ')) : translated;
			const [code, group] = row.id.split('-');
			const prof = [...new Set((other?.prof ? other.prof.split('&') : row.prof.split(',')).map((name) => name.trim()).filter(Boolean))];
			return {
				title: other?.title || row.title,
				type: other?.type || row.type,
				code,
				group,
				dept,
				...(row.syllabus && { syllabus: row.syllabus }),
				...(prof.length && { prof }),
				// The English list cuts long times off, before the room.
				where: parseRooms(row.time, locale),
				time: parseTimes(row.time),
				credit: Number(row.credit) || 0
			};
		});
		return { data, version, deptMap };
	};
	return { ko: convert('ko'), en: convert('en') };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const args = process.argv.slice(2);
	const kinds = ['regular', 'seasonal'].includes(args[0]) ? [args.shift()!] : ['regular', 'seasonal'];
	const [folder = 'node_modules/.cache/inha'] = args;
	mkdirSync(folder, { recursive: true });
	const departments = 'src/schools/inha/departments.json';
	const numbers: Record<string, number> = existsSync(departments) ? JSON.parse(readFileSync(departments, 'utf8')) : {};
	for (const kind of kinds) {
		const seasonal = kind === 'seasonal', parts = seasonal ? '[24]' : '[13]';
		let cached = true;
		const load = async (locale: Locale): Promise<{ term: string; file: string; lists: List[] }> => {
			const kept = readdirSync(folder).filter((name) => new RegExp(`^courses_20\\d\\d_${parts}_${locale}\\.json$`).test(name)).sort().at(-1);
			if (kept) return { term: kept.slice(8, 14), file: join(folder, kept), lists: JSON.parse(readFileSync(join(folder, kept), 'utf8')).lists };
			cached = false;
			return download(locale, seasonal, folder);
		};
		const ko = await load('ko'), en = await load('en');
		if (ko.term !== en.term) throw new Error(`Korean is of ${ko.term}, and English of ${en.term}`);

		const lists = { ko: ko.lists, en: seasonal ? withCodesOf(ko.lists, en.lists) : en.lists };
		const catalogs = toCatalogs(lists, numbers, Math.round(statSync(ko.file).mtimeMs));
		const { data } = catalogs.ko;
		const timed = data.filter(({ time }) => time.length).length;
		if (!data.length || timed < data.length / 2) throw new Error(`${ko.term} is not published: ${timed} of ${data.length} courses have a time`);
		await fillSyllabi('inha', ko.term, catalogs, join(folder, 'syllabi'), planLimit(cached));
		for (const locale of ['ko', 'en'] as const) {
			mkdirSync(`static/inha/${locale}`, { recursive: true });
			writeFileSync(`static/inha/${locale}/result_${ko.term}.json`, JSON.stringify(catalogs[locale]));
		}
		console.log(`${ko.term}: ${data.length} courses, ${timed} with a time, ${data.filter(({ where }) => where).length} with a room`);
		writeFileSync(departments, JSON.stringify(numbers, null, '\t') + '\n');
		addTerms('inha', [ko.term]);
	}
}
