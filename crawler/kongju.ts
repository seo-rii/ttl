/**
 * node crawler/kongju.ts 2026_1,2026_3 [cache]
 * The public 강의일람표 is a snapshot, with an HWP handbook and a supplement in a ZIP.
 * To update a term use a fresh cache, or supply the downloaded YYYY_T.zip yourself.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import XLSX from 'xlsx';
import { parseTermKey } from '../src/lib/core/terms.ts';
import type { Catalog, Lecture, TimeSlot } from '../src/lib/core/types.ts';
import { englishPlace, splitRooms } from '../src/schools/kongju/places.ts';
import { courseType, englishType } from '../src/schools/kongju/short.ts';
import { request } from './retry.ts';
import { addTerms } from './semesters.ts';
import { addKongjuDescriptions, loadKongjuDescriptions } from './kongju-plans.ts';

const SITE = 'https://www.kongju.ac.kr/bbs/KNU/2128/';
const notices: Record<string, number> = { '2026_1': 422106, '2026_3': 429677 };

async function download(term: string, file: string) {
	const article = notices[term];
	if (!article) throw new Error('Add the KNU notice number or supply ' + file);
	const page = await request('KNU ' + term, SITE + article + '/artclView.do');
	const link = /href="\/bbs\/KNU\/2128\/(\d+)\/download\.do"[^>]*>\s*[^<]*강의일람표[^<]*\.zip/i.exec(await page.text());
	if (!link) throw new Error('No KNU timetable ZIP for ' + term);
	const response = await request('KNU timetable ' + term, SITE + link[1] + '/download.do');
	const bytes = new Uint8Array(await response.arrayBuffer());
	if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new Error('Expected a KNU ZIP archive');
	writeFileSync(file, bytes);
}

export interface Table {
	headings: string[];
	rows: string[][];
}

/** HWP 5 BodyText has a 10-bit tag, 10-bit nesting level and 12-bit record length.
 * Each LIST_HEADER inside a TABLE carries the column and row. Keep separate paragraphs
 * in the same cell for instructors, meetings and rooms occupying multiple lines. */
export function readTables(section: Buffer): Table[] {
	const tables: Table[] = [];
	const headings: string[] = [];
	let depth = 0, col = -1;
	let row: string[] | undefined;
	for (let offset = 0; offset < section.length;) {
		const header = section.readUInt32LE(offset);
		const tag = header & 1023, level = (header >>> 10) & 1023;
		let size = header >>> 20;
		offset += 4;
		if (size === 4095) {
			size = section.readUInt32LE(offset);
			offset += 4;
		}
		if (offset + size > section.length) throw new Error('Truncated HWP record');
		const bytes = section.subarray(offset, offset + size);
		offset += size;
		if (tag === 77) {
			depth = level;
			tables.push({ headings: headings.splice(0), rows: [] });
			row = undefined;
		} else if (tag === 72 && tables.length && level === depth && size >= 30) {
			col = bytes.readUInt16LE(8);
			row = tables.at(-1)!.rows[bytes.readUInt16LE(10)] ??= [];
			row[col] = '';
		} else if (tag === 67) {
			// HWP inline controls occupy eight UTF-16 units.
			const text = bytes.toString('utf16le').replace(/[\x01-\x09\x0b\x0c\x0e-\x17].{7}/gs, '').trim();
			if (!text) continue;
			if (row && level > depth) row[col] = row[col] ? row[col] + '\n' + text : text;
			else if (level <= depth || !tables.length) headings.push(text);
		}
	}
	return tables;
}

const streams = (data: Buffer): { name: string; content: Buffer }[] => XLSX.CFB.read(data, { type: 'buffer' }).FileIndex;

export function timetable(zip: Buffer): Table[] {
	const files = streams(zip);
	for (const file of files) {
		if (!file.name.endsWith('.hwp')) continue;
		const body = streams(file.content).find((entry) => entry.name === 'Section0');
		if (!body) continue;
		const tables = readTables(inflateRawSync(Uint8Array.from(body.content)));
		const legend = tables.findIndex(({ rows }) => rows[0]?.includes('건물번호') && rows[0]?.includes('강의실명'));
		if (legend < 0) continue;
		const lectures = tables.slice(legend + 1);
		// The spring handbook's separate online list includes required SW classes
		// not reprinted in the three campus chapters. Prefer the main timetable.
		const printed = new Set(lectures.flatMap(({ rows }) => rows.flatMap((row) => [row[1], row[1]?.slice(0, 7)])));
		for (const { rows } of tables.slice(0, legend)) {
			if (rows[0]?.[1] !== '과목번호' || !rows[0].includes('담당교수')) continue;
			const extra = rows.slice(1).filter((row) => row[1] && !printed.has(row[1]));
			if (extra.length) lectures.unshift({ headings: [], rows: [rows[0], ...extra] });
		}
		return lectures;
	}
	throw new Error('No KNU lecture tables in the attached HWP files');
}

const compact = (value = '') => value.replace(/\s+/g, '');
const ditto = (text: string) => !text || /^[〃ʺ″"]+$/.test(text);

/** The timetable uses both "월1 월2" and "월1,2", and compact strings like "월234".
 * The handbook lists 50-minute daytime classes and 45-minute evening classes from
 * period 10. On Saturdays the latter start at 13:00, also 50 minutes apart. */
export function parseTimes(value: string): TimeSlot[] {
	const source = value.trim();
	if (/^(?:-|원격수업|통합정보시스템\s*참고|미개설)?$/.test(source)) return [];
	if (!/^[월화수목금토일][월화수목금토일\d\s,.~/]+$/.test(source)) throw new Error('Unknown KNU meeting ' + value);
	const times: TimeSlot[] = [];
	for (const [, day, numbers] of source.matchAll(/([월화수목금토일])([^월화수목금토일]+)/g)) {
		const date = '월화수목금토일'.indexOf(day);
		const periods = numbers.trim().replace(/\s*~\s*/g, '~').split(/[.\s,/]+/).filter(Boolean).flatMap((part) => {
			if (/^\d+~\d+$/.test(part)) {
				const [first, last] = part.split('~').map(Number);
				if (last > 15 || first > last) throw new Error('Invalid KNU range ' + part);
				return Array.from({ length: last - first + 1 }, (_, i) => first + i);
			}
			if (!/^\d+$/.test(part)) throw new Error('Invalid KNU period ' + part);
			return /^(?:1[0-5])+$/.test(part) ? part.match(/../g)!.map(Number) : [...part].map(Number);
		});
		if (!periods.length) throw new Error('Missing KNU period ' + value);
		for (const period of periods) {
			const night = period >= 10;
			const start = night ? (date === 5 ? 13 : 18) * 60 + 50 * (period - 10) : 480 + 60 * period;
			const end = start + (night ? 45 : 50);
			times.push({ date, sh: Math.floor(start / 60), sm: start % 60, eh: Math.floor(end / 60), em: end % 60 });
		}
	}
	const blocks: TimeSlot[] = [];
	for (const time of times.sort((a, b) => a.date - b.date || a.sh - b.sh || a.sm - b.sm)) {
		const last = blocks.at(-1);
		if (last && last.date === time.date && (time.sh - last.eh) * 60 + time.sm - last.em <= 10) {
			if (time.eh * 60 + time.em > last.eh * 60 + last.em) [last.eh, last.em] = [time.eh, time.em];
		} else blocks.push(time);
	}
	return blocks;
}

/** In the 2026 timetable a few cells lost digits or repeated the preceding course's code.
 * Pair the printed number AND title against the 2026학년도 교육과정 편람. */
const corrections: Record<string, string> = {
	'200775901 신재생에너지와미래환경': '2007756',
	'017400901 미학': '0174064',
	'023100801 미시경제학II': '0232038',
	'200917401 거시경제학II': '0232041',
	'023203801 재정학': '0232050',
	'023204101 경제통계의이해': '2009175',
	'200631901 농업농촌환경법': '2002366',
	'20100202 DELFA2프랑스어심화': '2010202',
	'61409401 포트폴리오II': '0614094',
	'2000877901 간호정보': '2008779',
	'2000877902 간호정보': '2008779',
	'200935501 광학검사장비설계': '2003017',
	'200935501 반도체공정및실습': '2005050',
	'20105701 술과음료의이해': '2006343'
};

function identity(number: string, title: string) {
	const digits = compact(number).replace(/[()]/g, '');
	if (!/^\d{6,10}$/.test(digits)) throw new Error('Unexpected KNU course number ' + number);
	const fixed = corrections[digits + ' ' + compact(title).normalize('NFKC')];
	const code = fixed ?? digits.slice(0, 7);
	const group = fixed ? digits.slice(-2) : digits.slice(7).padStart(2, '0');
	return { code, group };
}

interface Section {
	code: string;
	group: string;
	title: string;
	department: string;
	type: string;
	credit: number;
	prof: string[];
	rooms: string[];
	time: TimeSlot[];
}

const unique = (values: string[]) => [...new Set(values.filter(Boolean))];

function lecturers(teacher: string) {
	return unique(teacher.split(/[\n,/\\]/).flatMap((text) => {
		if (/^(?:20\d\d학년도|KONGJU NATIONAL UNIVERSITY)/.test(text)) return [];
		const name = compact(text);
		if (/^(?:강사(?:채용예정)?|\(?미정\)?)$/.test(name)) return [];
		return name.length <= 4 ? [name] : text.trim().split(/\s+/);
	}));
}

/** Tables headed by a department can continue on another page. Shared teaching,
 * general education and free electives are printed separately for each campus. */
export function offerings(tables: Table[]) {
	let campus = '공통', department = '', type = '';
	const sections: Section[] = [];
	const pages = new Set<string>();
	for (const { headings, rows } of tables) {
		for (const line of headings) {
			const place = /(신관|천안|예산)캠퍼스$/.exec(compact(line));
			if (place) campus = place[1];
			if (line.includes('☏')) {
				department = compact(line.split('[')[0]).replace(/^[\d-]+\./, '').replace(/\(주\)$/, '').replace(/[․‧]/g, '·');
			}
		}
		const header = rows[0].map(compact);
		// Some edited HWP pages repeat an entire preceding department table
		// under the next heading. Keep that heading for its continuation.
		if (department) {
			const page = JSON.stringify(rows);
			if (pages.has(page)) continue;
			pages.add(page);
		}
		const creditCol = header.indexOf('학점'), profCol = header.indexOf('담당교수');
		// Credit recognition for discontinued subjects is listed with the electives.
		if (headings.some((s) => compact(s).includes('성적인정교과목'))) continue;
		if (header[1] !== '과목번호' || creditCol < 0) throw new Error('Unexpected KNU table: ' + headings.at(-1));
		let title = '';
		let previous: Section | undefined;
		for (const row of rows.slice(1)) {
			if (!row?.some(Boolean)) continue;
			const label = compact(row[0]);
			if (!ditto(label)) type = courseType(label);
			if (!ditto(compact(row[2]))) title = row[2].replace(/\s+/g, ' ').trim();
			if (row.some((value) => compact(value) === '미개설')) continue;
			const teacher = profCol < 0 ? '' : row[profCol] ?? '';
			const prof = lecturers(teacher);
			const time = parseTimes(profCol < 0 ? '' : row[profCol + 1] ?? '');
			const rooms = profCol >= 0 && profCol + 3 < header.length ? splitRooms(row[profCol + 2] ?? '') : [];
			// A team-taught section has merged course cells but separate times and lecturers.
			if (!row[1] && previous && !row[creditCol]) {
				previous.time.push(...time);
				previous.rooms = unique([...previous.rooms, ...rooms]);
				previous.prof = unique([...previous.prof, ...prof]);
				continue;
			}
			const number = row[1] || (previous && !row[2] && previous.code);
			// One row for SW와문제해결 in the fall online supplement says 3.
			// The curriculum and other sections all specify 2.
			const credit = number === '2009095' && title === 'SW와문제해결' ? 2 : Number(row[creditCol]);
			if (!number || !title || !type || !row[creditCol] || !Number.isFinite(credit)) throw new Error('Incomplete KNU course ' + row);
			const section = identity(number, title);
			const area = type.startsWith('교양') ? '교양' : type === '일반선택' ? '일반선택' : '교직';
			const name = department || area + ' (' + campus + ')';
			const cleanTitle = title.endsWith('(' + section.group + ')') ? title.slice(0, -4).trim() : title;
			previous = { ...section, department: name, title: cleanTitle, type, credit, prof, rooms, time };
			sections.push(previous);
		}
	}
	if (!sections.length) throw new Error('Empty KNU timetable');
	// Online classes and internships are listed once per campus. In-person sections
	// can also have a row per instructor. Never combine different rooms or times.
	const shared = new Map<string, Section>();
	for (const section of sections) {
		const { department, prof, ...course } = section;
		const area = department.replace(/ \((?:신관|예산|천안)\)$/, ' (공통)');
		const key = JSON.stringify([area, course, course.group === '00' ? prof : null]);
		const existing = shared.get(key);
		if (!existing) shared.set(key, section);
		else {
			existing.prof = unique([...existing.prof, ...prof]);
			if (existing.department !== department) existing.department = area;
		}
	}
	return [...shared.values()];
}

export function toCatalogs(tables: Table[], numbers: Record<string, number>, version: number): Record<'ko' | 'en', Catalog> {
	const ko: Catalog = { data: [], deptMap: {}, version };
	const keys = new Set<string>();
	for (const row of offerings(tables)) {
		const { code, title, type, credit, prof, rooms, time, department } = row;
		const dept = numbers[department] ??= Math.max(0, ...Object.values(numbers)) + 1;
		ko.deptMap[dept] = department;
		// A few departments reuse the same printed section for different meetings.
		let group = row.group, occurrence = 1;
		while (keys.has(dept + '/' + code + '/' + group)) group = row.group + '-' + (++occurrence);
		keys.add(dept + '/' + code + '/' + group);
		ko.data.push({ code, group, dept, title, type, credit, ...(prof.length && { prof }), where: rooms.join('\n') || null, time });
	}
	const data = ko.data.map((course): Lecture => ({
		...course, type: englishType(course.type!),
		where: course.where?.split('\n').map(englishPlace).join('\n') ?? null
	}));
	return { ko, en: { data, version, deptMap: ko.deptMap } };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [terms = '', folder = 'node_modules/.cache/kongju'] = process.argv.slice(2);
	mkdirSync(folder, { recursive: true });
	const file = 'src/schools/kongju/departments.json';
	const numbers: Record<string, number> = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
	const saved: string[] = [];
	const descriptions = await loadKongjuDescriptions(folder);
	for (const term of terms.split(',').filter(Boolean).sort()) {
		parseTermKey(term);
		const zip = join(folder, term + '.zip');
		if (!existsSync(zip)) await download(term, zip);
		const catalogs = toCatalogs(timetable(readFileSync(zip)), numbers, Math.round(statSync(zip).mtimeMs));
		for (const locale of ['ko', 'en'] as const) {
			addKongjuDescriptions(catalogs[locale], descriptions);
			const dir = join('static/kongju', locale);
			mkdirSync(dir, { recursive: true });
			writeFileSync(join(dir, 'result_' + term + '.json'), JSON.stringify(catalogs[locale]));
		}
		console.log(term + ': ' + catalogs.ko.data.length + ' courses');
		saved.push(term);
	}
	if (!saved.length) throw new Error('No courses');
	writeFileSync(file, JSON.stringify(numbers, null, '\t') + '\n');
	addTerms('kongju', saved);
}
