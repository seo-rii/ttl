/**
 * node crawler/cnue.ts 2026_1,2026_3 [cache]
 *
 * CNUE publishes one timetable grid per grade, without registration codes.
 * courses.json assigns stable local identifiers to titles. Credits follow the
 * admission-year curriculum at https://www.cnue.ac.kr/cnue/info/curriculum.do
 * for the 2026 sections. In particular, the fourth year uses longer blocks.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import XLSX from 'xlsx';
import type { Catalog, Lecture, TimeSlot } from '../src/lib/core/types.ts';
import courses from '../src/schools/cnue/courses.json' with { type: 'json' };
import { namedPlace } from '../src/schools/cnue/places.ts';
import { DEPARTMENTS, TYPES } from '../src/schools/cnue/short.ts';
import { request } from './retry.ts';
import { addTerms } from './semesters.ts';
import { hwpParagraphs } from './cnue-snue-hwp.ts';

const notices: Record<string, [number, number]> = {
	// Revised timetable, then the list of cancelled courses.
	'2026_1': [40851, 40874],
	'2026_3': [41702, 41638]
};
const site = 'https://www.cnue.ac.kr/cnue/news/notice02.do';
const compact = (value: unknown) => String(value ?? '').replace(/\s+/g, '');
const keyOf = (title: string) => compact(title).replace(/Ⅱ/g, '2').replace(/Ⅰ/g, '1')
	.replace(/[,·/-]/g, '').replace(/\(\d\)$/, '')
	.replace('교실중심사회과수업연구성연구', '교실중심사회과수업구성연구');
const table = new Map(Object.entries(courses).map(([key, [code, credit, type]]) =>
	[key, { code: String(code), credit: Number(credit), type: String(type) }]));

// The published 대학 교육과정 documents cover different cohorts. The same
// title can have a different description or credit count in a later year.
const curricula: Record<number, [number, number]> = {
	2023: [36387, 55284],
	2024: [38228, 57714],
	2025: [38928, 59583],
	2026: [40815, 61009]
};
const descriptionKey = (title: string, credit: number) =>
	keyOf(title).replace(/·/g, '').replace(/실기I$/, '실기1') + '/' + credit;

export function courseDescriptions(paragraphs: string[], year: number) {
	if (compact(paragraphs[0]) !== year + '대학교육과정') throw new Error('Unexpected CNUE curriculum year');
	const start = paragraphs.lastIndexOf('교과목 개요');
	if (start < 0) throw new Error('Missing CNUE course descriptions');
	const entries = new Map<string, string>();
	const ambiguous = new Set<string>();
	for (let i = start + 1; i < paragraphs.length; i++) {
		const heading = /^◇\s*(.+?)\s*\((\d)학점\)(?:_자율선택심화)?$/.exec(paragraphs[i]);
		if (!heading) continue;
		const key = descriptionKey(heading[1], Number(heading[2]));
		const body = [];
		while (i + 1 < paragraphs.length && !/^(?:◇|[가-하\d][.)]\s)/.test(paragraphs[i + 1])) {
			body.push(paragraphs[++i]);
		}
		const overview = body.join(' ').replace(/\s+/g, ' ').trim();
		if (!overview) continue;
		if (entries.has(key) && entries.get(key) !== overview) ambiguous.add(key);
		entries.set(key, overview);
	}
	for (const key of ambiguous) entries.delete(key);
	return entries;
}

function curriculum(file: Buffer, year: number) {
	const entries = courseDescriptions(hwpParagraphs(file), year);
	if (!entries.size) throw new Error('Empty CNUE curriculum');
	return entries;
}

export async function loadCurricula(folder: string) {
	const plans = new Map<number, Map<string, string>>();
	for (const [key, [article, attachment]] of Object.entries(curricula)) {
		const file = join(folder, 'curriculum-' + key + '.hwp');
		const url = 'https://www.cnue.ac.kr/cnue/info/curriculum.do?mode=download&articleNo=' + article + '&attachNo=' + attachment;
		try {
			const cached = existsSync(file);
			const bytes = cached ? readFileSync(file) : Buffer.from(await (await request('CNUE curriculum ' + key, url, {}, [1000])).arrayBuffer());
			plans.set(Number(key), curriculum(bytes, Number(key)));
			if (!cached) writeFileSync(file, Uint8Array.from(bytes));
		} catch (error) {
			console.warn('Skipping CNUE curriculum ' + key, error);
		}
	}
	return plans;
}

function cancellations(bytes: Buffer) {
	const book = XLSX.read(bytes, { type: 'buffer' });
	const [head, ...rows] = XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[book.SheetNames[0]], { header: 1, defval: '' });
	if (head?.[1] !== '교과목명' || head[5] !== '학년' || !rows.length) throw new Error('Missing CNUE cancellation list');
	return new Set(rows.filter((r) => r[1]).map((r) => compact(r[5]) + '/' + keyOf(String(r[1]))));
}

function meeting(date: number, start: number, end: number): TimeSlot {
	if (start < 1 || end > 9 || start > end) throw new Error('Invalid CNUE period');
	// The university's room booking guide shows periods 4–9 as 12:10–13:00 through 17:10–18:00.
	// https://www.cnue.ac.kr/cnue/news/notice02.do?mode=view&articleNo=34091
	return { date, sh: start + 8, sm: 10, eh: end + 9, em: 0 };
}

function sections(value: string, date: number, start: number, end: number, address: string) {
	if (/^<?교양선택>?[(]?영역별택1/.test(compact(value))) return [];
	const text = value.trim().replace(/^<[^>]+>[^\n]*\n/, '').replace(/^택1\s*@?\s*\n/, '');
	// A merged cell can have two overlapping sets of periods. A trailing
	// annotation applies to all the options on that line, not the whole cell.
	const overrides = text.split('\n').flatMap((line) => {
		const digits = /(\d+)교시/.exec(line)?.[1];
		return [...line.matchAll(/<[^>]+>/g)].map(() => digits);
	});
	const clean = text.replace(/\[[^\]]*\](?:\s*[_-]\s*\d+교시(?:\(\d학점\))?)?/g, '').trim();
	const matches = [...clean.matchAll(/([^<>]+)<([^>]+)>/g)];
	if (!matches.length || !clean.endsWith('>')) throw new Error('Malformed CNUE cell at ' + address);
	return matches.map(([, heading, rooms], i) => {
		const parts = heading.replace(/^[,\s]+|\s+$/g, '').split(/\s+/);
		const prof = parts.pop()!.split('/').filter((name) => name && name !== '강사');
		const title = parts.join('').replace(/\(\d\)$/, '').replace('교실중심사회과수업연구성연구', '교실중심사회과수업구성연구');
		const course = table.get(keyOf(title));
		if (!course || !TYPES[course.type]) throw new Error('Unknown CNUE course at ' + address + ': ' + title);
		const digits = overrides[i];
		const first = digits ? Number(digits[0]) : start, last = digits ? Number(digits.at(-1)) : end;
		if (first < start || last > end) throw new Error('CNUE periods outside block at ' + address);
		const where = [...new Set(rooms.split(/[,/]/).map(compact).filter(Boolean))].join('\n');
		return { ...course, title, time: [meeting(date, first, last)], where, ...(prof.length && { prof }) };
	});
}

export function readWorkbook(bytes: Buffer, closed: Buffer, term: string, version: number, plans = new Map<number, Map<string, string>>()) {
	const book = XLSX.read(bytes, { type: 'buffer' });
	const cancelled = cancellations(closed);
	const lectures: Lecture[] = [];
	const counts = new Map<string, number>();
	for (let grade = 1; grade <= 4; grade++) {
		const name = grade + '학년';
		const sheet = book.Sheets[name];
		if (!sheet) throw new Error('Missing CNUE sheet: ' + name);
		const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, range: 0, defval: '' });
		const expected = term.slice(0, 4) + '학년도' + (term.endsWith('_1') ? '1' : '2') + '학기강의시간표(' + name + ')';
		if (compact(grid[0]?.[0]) !== expected) throw new Error('Wrong CNUE term or grade: ' + name);
		const focuses = grid[2].slice(2, 14).map(compact);
		if (focuses.join() !== Object.keys(DEPARTMENTS).slice(0, -1).join()) throw new Error('Unexpected CNUE departments: ' + name);
		const spans = new Map((sheet['!merges'] ?? []).map(({ s, e }) => [XLSX.utils.encode_cell(s), e]));
		for (let k = 0; k < 45; k++) {
			const r = k + 3, date = Math.floor(k / 9), period = k % 9 + 1;
			if (Number(grid[r]?.[1]) !== period || (period === 1 && compact(grid[r][0]) !== '월화수목금'[date])) {
				throw new Error('Unexpected CNUE period: ' + name + ' row ' + (r + 1));
			}
			for (let c = 2; c < 14; c++) {
				if (!compact(grid[r][c])) continue;
				const addr = XLSX.utils.encode_cell({ r, c });
				const end = spans.get(addr) ?? { r, c };
				const shared = end.c > c;
				const dept = DEPARTMENTS[shared ? '공통' : focuses[c - 2]][0];
				for (const lecture of sections(String(grid[r][c]), date, period, period + end.r - r, name + ' ' + addr)) {
					if (cancelled.has(grade + '/' + keyOf(lecture.title))) continue;
					const key = [lecture.code, grade, dept].join('/');
					const n = (counts.get(key) ?? 0) + 1;
					counts.set(key, n);
					const suffix = shared ? String.fromCharCode(64 + n) : String(dept).padStart(2, '0') + (n === 1 ? '' : '-' + n);
					const year = Number(term.slice(0, 4)) - grade + 1;
					const overview = plans.get(year)?.get(descriptionKey(lecture.title, lecture.credit));
					lectures.push({ ...lecture, group: grade + '-' + suffix, dept, ...(overview && { plan: { scope: 'course' as const, overview } }) });
				}
			}
		}
	}
	if (!lectures.length) throw new Error('Empty CNUE timetable');
	const catalog = (locale: 'ko' | 'en'): Catalog => ({
		version,
		deptMap: Object.fromEntries(Object.values(DEPARTMENTS).map(([id, ko, en]) => [id, locale === 'en' ? en : ko])),
		data: lectures.map((lecture) => ({
			...lecture, type: locale === 'en' ? TYPES[lecture.type!] : lecture.type,
			where: lecture.where?.split('\n').map((room) => namedPlace(room, locale)).join('\n') || null
		}))
	});
	return { ko: catalog('ko'), en: catalog('en') };
}

async function download(article: number, file: string) {
	const url = site + '?mode=view&articleNo=' + article;
	const html = await (await request('CNUE ' + article, url)).text();
	const link = /<a\b[^>]*class="file-down-btn xlsx"[^>]*href="(\?mode=download[^"]+)"/i.exec(html)?.[1];
	if (!link) throw new Error('Missing CNUE workbook: ' + url);
	const bytes = new Uint8Array(await (await request('CNUE Excel ' + article, site + link.replace(/&amp;/g, '&'))).arrayBuffer());
	if (bytes[0] !== 80 || bytes[1] !== 75) throw new Error('Expected an Excel workbook: ' + url);
	writeFileSync(file, bytes);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [terms = '', folder = 'node_modules/.cache/cnue'] = process.argv.slice(2);
	const keys = [...new Set(terms.split(','))].sort();
	for (const key of keys) if (!Object.hasOwn(notices, key)) throw new Error('No CNUE notice for ' + key);
	mkdirSync(folder, { recursive: true });
	const plans = await loadCurricula(folder);
	for (const key of keys) {
		const file = join(folder, key + '.xlsx'), closed = join(folder, key + '_closed.xlsx');
		if (!existsSync(file)) await download(notices[key][0], file);
		if (!existsSync(closed)) await download(notices[key][1], closed);
		const version = Math.round(Math.max(statSync(file).mtimeMs, statSync(closed).mtimeMs));
		const result = readWorkbook(readFileSync(file), readFileSync(closed), key, version, plans);
		for (const locale of ['ko', 'en'] as const) {
			const dir = join('static/cnue', locale);
			mkdirSync(dir, { recursive: true });
			writeFileSync(join(dir, 'result_' + key + '.json'), JSON.stringify(result[locale]));
		}
		console.log(key + ': ' + result.ko.data.length + ' courses');
	}
	addTerms('cnue', keys);
}
