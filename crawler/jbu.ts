/**
 * Joongbu University publishes both campuses as a single Excel workbook.
 * node crawler/jbu.ts 2026_1,2026_3 [cache]
 * The second semester uses the revised list of August 28, including cancellations.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import XLSX from 'xlsx';
import type { Catalog, Lecture, TimeSlot } from '../src/lib/core/types.ts';
import departments from '../src/schools/jbu/departments.json' with { type: 'json' };
import { building, namedPlace } from '../src/schools/jbu/places.ts';
import { TYPES } from '../src/schools/jbu/short.ts';
import { request } from './retry.ts';
import { addTerms } from './semesters.ts';
import { loadDescriptions, lookupDescription } from './jbu-plans.ts';

const files: Record<string, [number, number]> = { '2026_1': [329423, 1], '2026_3': [344173, 3] };
const departmentIds = new Map(Object.entries(departments));
const cell = (v: unknown) => String(v ?? '').trim();

// The first period is 09:10–10:00. Keep the slots assigned to online classes too.
// https://www.joongbu.ac.kr/menu.es?mid=f80303000000
export function meetings(text: string, rooms: string[]): TimeSlot[] {
	const source = text.replace(/\s+/g, '');
	const groups = [...source.matchAll(/([월화수목금토일])\((\d+(?:,\d+)*)\)/g)];
	if (!groups.length || groups.map((g) => g[0]).join('') !== source) throw new Error('Bad JBU time: ' + text);
	const slots: TimeSlot[] = [];
	for (const [index, [, day, list]] of groups.entries()) {
		const date = '월화수목금토일'.indexOf(day);
		const room = rooms.length > 1 && rooms.length === groups.length ? rooms[index] : undefined;
		for (const n of list.split(',').map(Number)) {
			if (n < 1 || n > 14) throw new Error('Bad JBU period: ' + text);
			const last = slots.at(-1);
			if (last && last.date === date && last.eh === n + 8 && last.room === room) last.eh++;
			else slots.push({ date, sh: n + 8, sm: 10, eh: n + 9, em: 0, ...(room && { room }) });
		}
	}
	return slots;
}

export function readWorkbook(bytes: Buffer, term: string, version: number, descriptions: Awaited<ReturnType<typeof loadDescriptions>> = new Map()) {
	const book = XLSX.read(bytes, { type: 'buffer' });
	const grid = XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[book.SheetNames[0]], { header: 1, defval: '' });
	const header = grid.findIndex((row) => row.includes('과목코드'));
	if (header < 0) throw new Error('Missing JBU schedule header');
	const columns = new Map(grid[header].map((name, index) => [cell(name), index]));
	const data: Lecture[] = [];
	const keys = new Set<string>();
	for (const row of grid.slice(header + 1)) {
		if (!row.some(cell)) continue;
		const get = (name: string) => cell(row[columns.get(name)!]);
		if (get('학년도') !== term.slice(0, 4) || (get('학기') || '1학기') !== (term.endsWith('_1') ? '1학기' : '2학기')) {
			throw new Error('Unexpected JBU semester: ' + term);
		}
		const dept = departmentIds.get(get('개설전공'));
		const type = get('이수구분'), code = get('과목코드'), group = get('분반'), title = get('과목명');
		const key = [code, group, dept].join('/');
		const credit = Number(get('학점')), cap = Number(get('수용인원'));
		if (dept === undefined || !Object.hasOwn(TYPES, type) || !/^\d{5}$/.test(code) || !title ||
			!group || keys.has(key) || !get('학점') || !Number.isFinite(credit)) throw new Error('Invalid JBU section: ' + row);
		keys.add(key);
		const rooms = get('강의실').split('/').map(cell).filter(Boolean);
		for (const room of rooms) if (!building(room)) throw new Error('Unknown JBU room: ' + room);
		const time = meetings(get('강의시간') || get('요일(교시)'), rooms);
		const prof = get('교원명').split(',').map(cell).filter((name) => name && name !== '교류학점');
		const where = rooms.join('\n') || (get('강의구분') === '원격강의' ? '온라인' : null);
		const plan = lookupDescription(descriptions, get('개설전공'), title, credit);
		data.push({ title, type, code, group, dept, credit, where, time, ...(prof.length && { prof }), ...(cap > 0 && { cap }), ...(plan && { plan }) });
	}
	if (!data.length) throw new Error('Empty JBU workbook');
	const catalog = (locale: 'ko' | 'en'): Catalog => ({
		version,
		deptMap: Object.fromEntries([...departmentIds].map(([name, id]) => [id, name])),
		data: data.map((lecture) => ({
			...lecture, type: locale === 'en' ? TYPES[lecture.type!] : lecture.type,
			where: locale === 'en' && lecture.where === '온라인' ? 'Online'
				: lecture.where?.split('\n').map((room) => namedPlace(room, locale)).join('\n') ?? null
		}))
	});
	return { ko: catalog('ko'), en: catalog('en') };
}

async function download(term: string, file: string) {
	const [notice, seq] = files[term];
	const url = 'https://www.joongbu.ac.kr/boardDownload.es?bid=0007&list_no=' + notice + '&seq=' + seq;
	const bytes = new Uint8Array(await (await request('JBU workbook ' + term, url)).arrayBuffer());
	if (bytes[0] !== 80 || bytes[1] !== 75) throw new Error('Expected an Excel workbook: ' + url);
	writeFileSync(file, bytes);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [terms = '', folder = 'node_modules/.cache/jbu'] = process.argv.slice(2);
	const keys = [...new Set(terms.split(','))].sort();
	for (const key of keys) if (!Object.hasOwn(files, key)) throw new Error('No JBU notice for ' + key);
	mkdirSync(folder, { recursive: true });
	const descriptions = await loadDescriptions(folder);
	for (const key of keys) {
		const file = join(folder, key + '.xlsx');
		if (!existsSync(file)) await download(key, file);
		const result = readWorkbook(readFileSync(file), key, Math.round(statSync(file).mtimeMs), descriptions);
		for (const locale of ['ko', 'en'] as const) {
			const dir = join('static/jbu', locale);
			mkdirSync(dir, { recursive: true });
			writeFileSync(join(dir, 'result_' + key + '.json'), JSON.stringify(result[locale]));
		}
		console.log(key + ': ' + result.ko.data.length + ' courses');
	}
	addTerms('jbu', keys);
}
