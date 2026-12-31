/**
 * Saves the catalogs of Konkuk University, Seoul campus, from its public course search, without signing in:
 * `node crawler/konkuk.ts 2026_3,2026_4 [folder]`. What it answers is kept in the folder, and read from there if it is in it.
 * The search is only in Korean. The English titles are from the descriptions of the courses, one by one.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Locale } from '../src/lib/core/preferences.ts';
import type { Catalog, Lecture, TimeSlot } from '../src/lib/core/types.ts';
import { englishPlace } from '../src/schools/konkuk/places.ts';
import { request } from './retry.ts';
import { addTerms } from './semesters.ts';
import { fillSyllabi, planLimit } from './syllabus-exams.ts';

const SITE = 'https://sugang.konkuk.ac.kr/sugang/';
const PAGE = `${SITE}jsp/search/searchMainOuter.jsp`;

/** What the search calls the terms. */
const TERMS: Record<string, string> = { 1: 'B01011', 2: 'B01014', 3: 'B01012', 4: 'B01015' };

/**
 * The types of courses that colleges have (전선, 전필, 전기, 지교, 지필, 융필, 융선), and those that only the whole university has.
 * Asked for the whole university, the search leaves out what is of a college, and does not say so.
 */
const OF_COLLEGES = ['B04045', 'B04044', 'B0404O', 'B04043', 'B04061', 'B04071', 'B04072'];
const OF_ALL = ['B04046', 'B04047', 'B0404P', 'B04054', 'B04065'];
const ALL = '006751';

/** What is used of a section, as the search has it. */
export interface Row {
	/** 학수번호 of the course, "BBAB05909", and 과목번호 of the section, "3148". */
	haksu_id: string;
	sbjt_id: string;
	typl_nm: string;
	/** "B04045" and its name, "전선" */
	pobt_div?: string;
	pobt_div_nm: string;
	open_sust_nm: string;
	pnt: number;
	kor_nm: string;
	/** " 화13-15(공A1510), 목13-15(공A1510)" */
	room_nm: string;
}

/** A college or department. */
export interface Unit {
	code: string;
	name: string;
	name_en: string;
}

export interface Answers {
	units: Unit[];
	rows: Row[];
}

/** Asks the search like the page that it is on, which has to be open. */
async function open(): Promise<(address: string, form?: Record<string, string>) => Promise<string>> {
	const cookies = new Map<string, string>();
	const ask = async (address: string, form?: Record<string, string>) => {
		await new Promise((resolve) => setTimeout(resolve, 1000));
		const response = await request('konkuk', address, {
			headers: { 'user-agent': 'course-catalog-script', referer: PAGE, cookie: [...cookies].map((pair) => pair.join('=')).join('; ') },
			...(form && { method: 'POST', body: new URLSearchParams(form) })
		});
		for (const entry of response.headers.getSetCookie()) {
			const [, name, value] = /^([^=]+)=([^;]*)/.exec(entry) ?? [];
			if (name) cookies.set(name, value);
		}
		return response.text();
	};
	await ask(PAGE);
	return ask;
}

async function download(term: string): Promise<Answers> {
	const [pYear, part] = term.split('_'), pTerm = TERMS[part];
	const ask = await open();
	const rows = async <T>(attribute: string, form: Record<string, string>): Promise<T[]> =>
		JSON.parse(await ask(`${SITE}search?attribute=${attribute}`, { pYear, pTerm, ...form })).rows;
	const list = (pPobt: string, unit: string) => rows<Row>('lectListOuter', {
		pPobt, pSearchGb: '1', pUniv: unit, pSustMjCd: unit, pLang: '', pKind: '', pSearchKind: '1', pSearchNm: ''
	});

	const colleges = await rows<Unit>('cbxList&gbn=U', { pUniv: '', pSustMjCd: '', lang: 'ko' });
	const units = await rows<Unit>('cbxList&gbn=M', { pUniv: ALL, pSustMjCd: '', lang: 'ko' });
	const found: Row[] = [];
	for (const type of [...OF_ALL, ...OF_COLLEGES]) found.push(...await list(type, ALL));
	for (const { code } of colleges) if (code !== ALL) for (const type of OF_COLLEGES) found.push(...await list(type, code));
	const none = [...OF_ALL, ...OF_COLLEGES].filter((type) => !found.some(({ pobt_div }) => pobt_div === type));
	if (none.length) console.warn(`${term}: no courses of the types ${none.join(', ')}`);
	return { units: [...colleges, ...units].map(({ code, name, name_en }) => ({ code, name: name.trim(), name_en: name_en.trim() })), rows: found };
}

/** The English title in the description of a course (과목해설), "" if it has none. */
export function parseTitle(html: string): string {
	const [, title = ''] = /영문교과목명\s*<\/th>\s*<td[^>]*>([\s\S]*?)<\/td>/.exec(html) ?? [];
	const text = title.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#0?39;/g, '\'').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
	return clean(text);
}

const clean = (text: string) => text.replace(/\s+/g, ' ').trim();

/** Adds the English titles of courses that are not in the file yet. */
async function addTitles(file: string, year: string, codes: string[]): Promise<Record<string, string>> {
	const titles: Record<string, string> = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
	const missing = codes.filter((code) => !(code in titles));
	const save = () => writeFileSync(file, JSON.stringify(titles));
	if (!missing.length) return titles;
	const ask = await open();
	for (const [i, code] of missing.entries()) {
		const html = await ask(`${SITE}search?attribute=commentPop&pOpenYy=${year}&pHaksuId=${code}`);
		if (!/영문교과목명|교과해설 정보가 존재하지 않습니다/.test(html)) throw new Error(`The description of ${code} looks different`);
		titles[code] = parseTitle(html);
		if (i % 20 === 0) save();
	}
	save();
	return titles;
}

const DAYS = '월화수목금토일';

/**
 * The periods of the university's table (교시별 시간 안내), in minutes: half an hour each from 9:00, and 45 minutes each in the
 * evening. In summer and winter there are nine, of an hour. A period that is not in the table has no time.
 * https://www.konkuk.ac.kr/konkuk/2367/subview.do
 */
const REGULAR = Array.from({ length: 23 }, (_, i) => (i < 18 ? [540 + 30 * i, 570 + 30 * i] : [1095 + 45 * (i - 18), 1140 + 45 * (i - 18)]));
const SHORT = Array.from({ length: 9 }, (_, i) => [540 + 60 * i, 600 + 60 * i]);

/** "화13-15(공A1510), 목19(온라인(녹화))": a day, its periods and a room, each. */
const meetings = (text: string) => [...text.matchAll(/([월화수목금토일])(\d+)(?:-(\d+))?(?:\(((?:[^()]|\([^()]*\))*)\))?/g)]
	.map(([, day, from, to = from, room = '']) => ({ date: DAYS.indexOf(day), from: Number(from), to: Number(to), room: room.trim() }));

/** Periods in a row are one class. */
export function parseTimes(text: string, short: boolean): TimeSlot[] {
	const table = short ? SHORT : REGULAR;
	const days = new Map<number, Set<number>>();
	for (const { date, from, to } of meetings(text)) {
		if (!days.has(date)) days.set(date, new Set());
		for (let period = from; period <= to; period++) if (table[period - 1]) days.get(date)!.add(period);
	}
	return [...days].sort(([a], [b]) => a - b).flatMap(([date, periods]) => {
		const runs: number[][] = [];
		for (const period of [...periods].sort((a, b) => a - b)) {
			if (runs.at(-1)?.at(-1) === period - 1) runs.at(-1)!.push(period);
			else runs.push([period]);
		}
		return runs.map((run) => {
			const [start] = table[run[0] - 1], [, end] = table[run.at(-1)! - 1];
			return { date, sh: Math.floor(start / 60), sm: start % 60, eh: Math.floor(end / 60), em: end % 60 };
		});
	});
}

const ONLINE = 'e-러닝';
/** In place of a room or a teacher that is not known yet. */
const NONE = '미배정';

/** The rooms, one per line, and the online part last. */
export function parseRooms(text: string, locale: Locale): string | null {
	const rooms = new Set(meetings(text).map(({ room }) => room).filter((room) => room && room !== NONE && !room.startsWith('온라인')));
	const online = text.includes(ONLINE) || text.includes('온라인');
	return [...[...rooms].map((room) => (locale === 'ko' ? room : englishPlace(room))), ...(online ? [locale === 'ko' ? ONLINE : 'e-Learning'] : [])].join('\n') || null;
}

/** What the types are short for, by the university's tables of them in both languages (이수구분별 표기 안내). */
const TYPES: Record<string, readonly [ko: string, en: string]> = {
	전기: ['전공기초', 'Major Basic'],
	전필: ['전공필수', 'Major Compulsory'],
	전선: ['전공선택', 'Major Elective'],
	기교: ['기초교양', 'Basic General Education'],
	심교: ['심화교양', 'Advanced General Education'],
	반교: ['기반교양', 'Fundamental General Education'],
	지교: ['지정교양', 'Major General'],
	교직: ['교직', 'Teacher Training'],
	일선: ['일반선택', 'General Elective'],
	융필: ['융합전공필수', 'Convergence Major Compulsory'],
	융선: ['융합전공선택', 'Convergence Major Elective']
};

/** Units whose English name is missing in the search, or that of an office. */
const ENGLISH: Record<string, string> = {
	교육학과: 'Education',
	건축대학: 'College of Architecture',
	상허교양대학: 'Sang-Huh College',
	국제교류협력팀: 'International Exchange'
};

const SMALL = ['OF', 'AND', 'IN', 'FOR', 'THE'];
const CAPITALS = ['AI', 'ICT', 'KU', 'MICE'];

/** "Korean Language & Literature" for "KOREAN LANGUAGE & LITERATURE". */
export const capitalised = (name: string) => (/[a-z]/.test(name) ? name : name.replace(/[A-Z]+/g, (word, at: number) =>
	(CAPITALS.includes(word) ? word : at && SMALL.includes(word) ? word.toLowerCase() : word[0] + word.slice(1).toLowerCase())));

/**
 * Both catalogs of a term. `numbers` are those of the departments by their Korean name, which go on
 * with every new one, as timetables and links are saved with them.
 */
export function toCatalogs({ units, rows }: Answers, titles: Record<string, string>, short: boolean, numbers: Record<string, number>, version: number): Record<Locale, Catalog> {
	const sections = [...new Map(rows.map((row) => [row.sbjt_id, row])).values()]
		.sort((a, b) => (a.haksu_id + a.sbjt_id < b.haksu_id + b.sbjt_id ? -1 : 1));
	const english = new Map(units.map(({ name, name_en }) => [name, name_en]));
	for (const name of [...new Set(sections.map((row) => clean(row.open_sust_nm)))].sort()) {
		numbers[name] ??= Math.max(0, ...Object.values(numbers)) + 1;
	}
	const convert = (locale: Locale): Catalog => {
		const deptMap: Record<string, string> = {};
		const data = sections.map((row): Lecture => {
			const department = clean(row.open_sust_nm), dept = numbers[department];
			deptMap[dept] = locale === 'ko' ? department : ENGLISH[department] ?? capitalised(english.get(department) || department);
			const prof = [...new Set(row.kor_nm.split(',').map(clean).filter((name) => name && name !== NONE))];
			return {
				title: (locale === 'en' && titles[row.haksu_id]) || clean(row.typl_nm),
				type: TYPES[row.pobt_div_nm]?.[locale === 'ko' ? 0 : 1] ?? row.pobt_div_nm,
				code: row.haksu_id,
				group: row.sbjt_id,
				dept,
				...(prof.length && { prof }),
				where: parseRooms(row.room_nm, locale),
				time: parseTimes(row.room_nm, short),
				credit: Number(row.pnt) || 0
			};
		});
		return { data, version, deptMap };
	};
	return { ko: convert('ko'), en: convert('en') };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [terms = '', folder = 'node_modules/.cache/konkuk'] = process.argv.slice(2);
	const saved = terms.split(',').filter((term) => /^20\d\d_[1-4]$/.test(term));
	mkdirSync(folder, { recursive: true });
	const departments = 'src/schools/konkuk/departments.json';
	const numbers: Record<string, number> = existsSync(departments) ? JSON.parse(readFileSync(departments, 'utf8')) : {};
	for (const term of saved) {
		const file = join(folder, `courses_${term}.json`), short = /[24]$/.test(term);
		const cached = existsSync(file);
		if (!cached) writeFileSync(file, JSON.stringify(await download(term)));
		const answers: Answers = JSON.parse(readFileSync(file, 'utf8'));
		const codes = [...new Set(answers.rows.map(({ haksu_id }) => haksu_id))].sort();
		const titles = await addTitles(join(folder, 'titles.json'), term.slice(0, 4), codes);
		const catalogs = toCatalogs(answers, titles, short, numbers, Math.round(statSync(file).mtimeMs));
		const { data } = catalogs.ko;
		const timed = data.filter(({ time }) => time.length).length;
		if (!data.length || (!short && timed < data.length / 2)) throw new Error(`${term} is not published: ${timed} of ${data.length} courses have a time`);
		await fillSyllabi('konkuk', term, catalogs, join(folder, 'syllabi'), planLimit(cached));
		for (const locale of ['ko', 'en'] as const) {
			mkdirSync(`static/konkuk/${locale}`, { recursive: true });
			writeFileSync(`static/konkuk/${locale}/result_${term}.json`, JSON.stringify(catalogs[locale]));
		}
		console.log(`${term}: ${data.length} courses, ${timed} with a time, ${data.filter(({ where }) => where).length} with a room`);
		writeFileSync(departments, JSON.stringify(numbers, null, '\t') + '\n');
	}
	addTerms('konkuk', saved);
}
