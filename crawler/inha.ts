/**
 * Saves the catalog of Inha University from its public course list, without signing in: `node crawler/inha.ts [folder]`.
 * The list only has the current semester. It is asked for each department and each kind of general course, in both
 * languages, and what it answers is kept in the folder, and read from there if it is in it.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Locale } from '../src/lib/core/preferences.ts';
import { defaultTerm, koreaDate, koreaDay } from '../src/lib/core/terms.ts';
import type { Catalog, Lecture, TimeSlot } from '../src/lib/core/types.ts';
import { englishPlace } from '../src/schools/inha/places.ts';

const SITE = 'https://sugang.inha.ac.kr/sugang/';
const PAGE = `${SITE}SU_51001/Lec_Time_Search.aspx`;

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

/** The sections in a table of the list. */
export function parseRows(html: string): Row[] {
	return [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].flatMap(([, row]) => {
		const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(([, cell]) => decode(cell));
		if (cells.length < 13 || !/^\w+-\w+$/.test(cells[0])) return [];
		const [id, , title, , credit, type, time, prof] = cells;
		return [{ id, title, credit, type, time, prof }];
	});
}

/** "2026_3" for "2026 학년도 2학기" or "2026 Fall/Winter Semester" above the table. */
export function parseTerm(html: string): string | null {
	const [, year, part] = /(20\d\d)\s*(?:학년도)?\s*([12]\s*학기|Spring|Fall)/.exec(decode(html.replace(/<(script|select)[\s\S]*?<\/\1>/g, ''))) ?? [];
	return year ? `${year}_${/^(?:1|Spring)/.test(part) ? 1 : 3}` : null;
}

async function download(locale: Locale): Promise<{ term: string; lists: List[] }> {
	const cookies = new Map<string, string>();
	const ask = async (url: string, form?: Record<string, string>) => {
		await new Promise((resolve) => setTimeout(resolve, 700));
		const response = await fetch(url, {
			headers: { 'user-agent': 'course-catalog-script', cookie: [...cookies].map((pair) => pair.join('=')).join('; ') },
			...(form && { method: 'POST', body: new URLSearchParams(form) })
		});
		if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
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
	const term = parseTerm(page);
	const asked = { ...hidden(page), rdoKwamokGubun: '99' };
	const departments = options(page, 'ddlDept'), kinds = options(page, 'ddlKita');
	if (!term || !departments.length || !kinds.length) throw new Error('The course list looks different');

	const lists: List[] = [];
	for (const { code, name } of departments) {
		lists.push({ kind: 'dept', code, name, rows: parseRows(await ask(PAGE, { ...asked, ddlDept: code, ddlKita: kinds[0].code, ibtnSearch1: '조회' })) });
	}
	for (const { code, name } of kinds) {
		lists.push({ kind: 'etc', code, name, rows: parseRows(await ask(PAGE, { ...asked, ddlDept: departments[0].code, ddlKita: code, ibtnSearch2: '조회' })) });
	}
	return { term, lists };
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

/** Periods in a row are one class. The 셀 of online lectures are on no day and have no time. */
export function parseTimes(text: string): TimeSlot[] {
	const slots: [date: number, start: number, end: number][] = [];
	for (const [, periods] of meetings(text)) {
		let date = -1;
		for (const [, day, number] of periods.matchAll(/(\D?)(\d+)/g)) {
			if (day && day !== ',') date = DAYS.indexOf(day);
			const start = FIRST + (Number(number) - 1) * LENGTH, last = slots.at(-1);
			if (date < 0 || start < FIRST || start >= MIDNIGHT) continue;
			if (last?.[0] === date && last[2] === start) last[2] += LENGTH;
			else if (!slots.some(([on, from, to]) => on === date && from <= start && start < to)) slots.push([date, start, start + LENGTH]);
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
	const [folder = 'node_modules/.cache/inha'] = process.argv.slice(2);
	mkdirSync(folder, { recursive: true });
	const kept = (locale: Locale) => readdirSync(folder).filter((name) => /^courses_20\d\d_[13]_(ko|en)\.json$/.test(name) && name.includes(`_${locale}.`)).sort().at(-1);
	const load = async (locale: Locale): Promise<{ term: string; file: string; lists: List[] }> => {
		const name = kept(locale);
		if (name) return { term: name.slice(8, 14), file: join(folder, name), lists: JSON.parse(readFileSync(join(folder, name), 'utf8')).lists };
		const { term, lists } = await download(locale);
		const file = join(folder, `courses_${term}_${locale}.json`);
		writeFileSync(file, JSON.stringify({ lists }));
		return { term, file, lists };
	};
	const ko = await load('ko'), en = await load('en');
	if (ko.term !== en.term) throw new Error(`Korean is of ${ko.term}, and English of ${en.term}`);

	const departments = 'src/schools/inha/departments.json', semesters = 'src/schools/inha/semesters.json';
	const numbers: Record<string, number> = existsSync(departments) ? JSON.parse(readFileSync(departments, 'utf8')) : {};
	const catalogs = toCatalogs({ ko: ko.lists, en: en.lists }, numbers, Math.round(statSync(ko.file).mtimeMs));
	const { data } = catalogs.ko;
	const timed = data.filter(({ time }) => time.length).length;
	if (!data.length || timed < data.length / 2) throw new Error(`${ko.term} is not published: ${timed} of ${data.length} courses have a time`);
	for (const locale of ['ko', 'en'] as const) {
		mkdirSync(`static/inha/${locale}`, { recursive: true });
		writeFileSync(`static/inha/${locale}/result_${ko.term}.json`, JSON.stringify(catalogs[locale]));
	}
	console.log(`${ko.term}: ${data.length} courses, ${timed} with a time, ${data.filter(({ where }) => where).length} with a room`);
	// The terms saved before stay.
	const saved: string[] = existsSync(semesters) ? JSON.parse(readFileSync(semesters, 'utf8')).selectable : [];
	const selectable = [...new Set([...saved, ko.term])].sort();
	writeFileSync(departments, JSON.stringify(numbers, null, '\t') + '\n');
	writeFileSync(semesters, JSON.stringify({ selectable, default: defaultTerm(selectable, koreaDate()), collected: koreaDay() }, null, '\t') + '\n');
}
