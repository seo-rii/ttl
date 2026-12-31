/**
 * Cheongju National University of Education. Each notice has four HWP5 grids:
 * weekdays and periods down the left, the twelve concentrations across the top.
 * Run node crawler/cje.ts 2026_1,2026_3 [cache]. Delete a cached HWP to refresh.
 * The grid gives names, not course numbers. courses.json assigns stable local
 * CJ keys and credits from the admission-year curricula cited in graduation.json.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import XLSX from 'xlsx';
import type { Catalog, Lecture, TimeSlot } from '../src/lib/core/types.ts';
import courses from '../src/schools/cje/courses.json' with { type: 'json' };
import outlines from './cje-plans.json' with { type: 'json' };
import { namedPlace } from '../src/schools/cje/places.ts';
import { DEPARTMENTS, TYPES } from '../src/schools/cje/short.ts';
import { request } from './retry.ts';
import { addTerms } from './semesters.ts';

const site = 'https://www.cje.ac.kr';
const notices: Record<string, number> = { '2026_1': 94831, '2026_3': 95207 };
const byTitle = courses as unknown as Record<string, [string, number, string]>;

interface Cell {
	r: number;
	c: number;
	width: number;
	height: number;
	text: string;
}

// HWP_TAG_TABLE, LIST_HEADER and PARA_TEXT. Preserve both spans: a single
// period or department sometimes occupies multiple underlying rows or columns.
function grids(file: Buffer) {
	const streams: { name: string; content: Buffer }[] = XLSX.CFB.read(file, { type: 'buffer' }).FileIndex;
	const body = streams.find((entry) => entry.name === 'Section0');
	if (!body) throw new Error('CJE: no HWP body');
	const section = inflateRawSync(Uint8Array.from(body.content));
	const tables: { heading: string; cells: Cell[] }[] = [];
	let depth = 0, heading = '';
	let cell: Cell | undefined;
	for (let offset = 0; offset < section.length;) {
		const header = section.readUInt32LE(offset);
		offset += 4;
		const level = (header >>> 10) & 1023, tag = header & 1023;
		let size = header >>> 20;
		if (size === 4095) {
			size = section.readUInt32LE(offset);
			offset += 4;
		}
		if (offset + size > section.length) throw new Error('CJE: truncated HWP record');
		const data = section.subarray(offset, offset + size);
		offset += size;
		if (tag === 77) {
			tables.push({ heading, cells: [] });
			depth = level;
			heading = '';
			cell = undefined;
		} else if (tag === 72 && level === depth && size >= 30 && tables.length) {
			cell = { c: data.readUInt16LE(8), r: data.readUInt16LE(10), width: data.readUInt16LE(12), height: data.readUInt16LE(14), text: '' };
			tables.at(-1)!.cells.push(cell);
		} else if (tag === 67) {
			const text = data.toString('utf16le').replace(/[\x01-\x09\x0b\x0c\x0e-\x17].{7}/gs, '').replace(/[\s\x00-\x1F]/g, '');
			if (!tables.length || level <= depth) heading += text;
			else if (cell) cell.text += text;
		}
	}
	return tables.filter(({ cells }) => cells.some(({ r, c, text }) => r === 1 && c === 1 && text === '심화교시'));
}

// Several practical courses use the same name for two different credit-bearing
// stages. The concentrations table distinguishes them by year and semester.
function canonical(title: string, grade: number, fall: boolean) {
	if (/^초등(구기|무용|체조|육상)지도법$/.test(title)) return title + (fall ? '(심화2)' : '(심화1)');
	if (title === '기악실기' || title === '음악교육세미나') {
		return title + ((grade === 3) === (title === '기악실기') ? '(심화1)' : '(심화2)');
	}
	return title.replace('인물을로', '인물로').replace('화학세계', '화학의세계').replace('에듀커리어-', '에듀커리어:')
		.replace('CultureinMotion', 'Culture in Motion').replace('Move&Groove', 'Move & Groove')
		.replace('사회문화의이해', '사회·문화의이해').replace('수영안전및생존', '수상안전및생존').replace('화Ⅱ', '화2');
}

function* choices(text: string) {
	const line = text.replace(/,$/, '').replace(/(?:성찰과통찰|탐구와융합|공감과소통|창의와표현)[ⅠⅡⅢ]?|교육학교육선택|공통실기/g, '')
		.replace('(고급,중급)', '').replace('탁구장(피트니스센터)', '피트니스센터')
		.replace('박영희문313', '박영희,문313').replace(/^물\)/, '(물)').replace('※10교시운영', ')').replace(/\*\d+-\d+교시운영/, '');
	let end = 0;
	for (const match of line.matchAll(/\(([^()]*,[^()]*)\)/g)) {
		const raw = line.slice(end, match.index).replace(/^,|^\([생물화지]\)/g, '');
		end = match.index + match[0].length;
		const suffix = /^(?:체육|음악|미술)실기[AB]$/.test(raw) ? null : /_?([A-F](?:,[A-F])?)(?:_.*)?$/.exec(raw);
		const name = suffix ? raw.slice(0, suffix.index) : raw;
		const sections = text.includes('(고급,중급)') ? match[1].split(',') : [match[1]];
		for (const [i, section] of sections.entries()) {
			const prof: string[] = [], rooms: string[] = [];
			for (const part of section.split(/[,/_]/)) {
				if (/^(?:[가-힣]\d{3}|피트니스센터|야영장|테니스장|수영장|스키장|체육관)$/.test(part)) rooms.push(part);
				else prof.push(part);
			}
			if (!prof.length || !rooms.length) throw new Error('CJE: missing staff or room in ' + text);
			for (const tag of suffix?.[1].split(',') ?? ['']) {
				yield { name, prof, rooms, tag, level: sections.length > 1 ? ['고급', '중급'][i] : '' };
			}
		}
	}
	if (end !== line.length) throw new Error('CJE: unread course ' + line.slice(end));
}

export function readTimetable(file: Buffer, term: string, version: number) {
	const fall = term.endsWith('_3');
	const tables = grids(file);
	if (tables.length !== 4) throw new Error('Expected four CJE grade tables');
	const sections = new Map<string, Lecture>();
	for (const [index, { heading, cells }] of tables.entries()) {
		const grade = index + 1;
		if (!Object.hasOwn(notices, term) || !heading.includes('2026학년도' + grade + '학년' + (fall ? 2 : 1) + '학기')) {
			throw new Error('Wrong CJE grade or semester: ' + heading);
		}
		const headers = cells.filter(({ r, c }) => r === 1 && c >= 2);
		if (headers.length !== 12 || headers.some(({ text }, i) => text + '과' !== DEPARTMENTS[i][0])) {
			throw new Error('Unexpected CJE concentration order: ' + heading);
		}
		const days: number[] = [], periods: number[] = [];
		for (const { r, c, height, text } of cells) {
			if (r < 2 || c > 1) continue;
			for (let i = r; i < r + height; i++) {
				if (c === 0) days[i] = '월화수목금'.indexOf(text);
				else periods[i] = Number(text);
			}
		}
		for (const { r, c, width, height, text } of cells) {
			if (!text || r < 2 || c < 2 || text === '좌동') continue;
			const date = days[r];
			// Some fall rows have their vertical rules just left of the column above.
			const header = headers.find((h) => c <= h.c && h.c < c + width) ?? headers.findLast((h) => h.c < c);
			if (!header || !(date >= 0) || days[r + height - 1] !== date) throw new Error('CJE: bad grid at ' + text);
			for (const { name, tag, level, prof, rooms } of choices(text)) {
				const title = canonical(name, grade, fall);
				if (!Object.hasOwn(byTitle, title)) throw new Error('Unknown CJE course: ' + title);
				const [code, credit, type] = byTitle[title];
				const extra = /\*(\d+)-(\d+)교시운영/.exec(text);
				const tenth = title === '음악실기B' && text.includes('※10교시');
				const start = tenth ? 10 : extra ? Number(extra[1]) : periods[r];
				const end = tenth ? 10 : extra ? Number(extra[2]) : periods[r + height - 1];
				if (!(start > 0 && end >= start && end <= 11)) throw new Error('CJE: invalid periods at ' + text);
				const shared = tag || (type === '교양' && !level && title !== '철학의이해');
				const dept = shared ? DEPARTMENTS.length : headers.indexOf(header) + 1;
				// A shared elective can be repeated across separated blocks of the same
				// row. Conversely the same letter may be reused at a different hour.
				const group = grade + '-' + (shared ? tag + '월화수목금'[date] + start : String(dept).padStart(2, '0') + level);
				const key = code + '/' + group;
				// 1교시 is 09:10–10:00. CJE notices 88101 and 95297 confirm the same ten-minute offset.
				const slot: TimeSlot = { date, sh: start + 8, sm: 10, eh: end + 9, em: 0, room: rooms.join('\n') };
				const existing = sections.get(key);
				if (!existing) {
					const overview = (outlines as Record<string, string>)[title];
					sections.set(key, {
						title, code, group, dept, type, credit, prof, where: slot.room, time: [slot],
						...(overview && { plan: { scope: 'course', overview } })
					});
				} else if (shared) {
					if (slot.room !== existing.where || prof.join() !== existing.prof?.join()) throw new Error('Ambiguous CJE section: ' + key);
				} else {
					// Separate art, music and science periods make one credit-bearing course.
					existing.time.push(slot);
					existing.prof = [...new Set([...existing.prof!, ...prof])];
					existing.where = [...new Set([...existing.where!.split('\n'), ...rooms])].join('\n');
				}
			}
		}
	}
	if (!sections.size) throw new Error('Empty CJE timetable');
	const catalog = (locale: 'ko' | 'en'): Catalog => ({
		version,
		deptMap: Object.fromEntries(DEPARTMENTS.map(([ko, en], i) => [i + 1, locale === 'ko' ? ko : en])),
		data: [...sections.values()].map((lecture) => ({
			...lecture,
			type: locale === 'ko' ? lecture.type : TYPES[lecture.type!],
			where: lecture.where!.split('\n').map((line) => namedPlace(line, locale)).join('\n'),
			time: lecture.time.map(({ room, ...slot }) => room === lecture.where ? slot : { ...slot, room })
		}))
	});
	return { ko: catalog('ko'), en: catalog('en') };
}

async function download(term: string) {
	const url = site + '/web/board/brdDetail.do?menu_cd=000210&num=' + notices[term];
	const notice = await request('CJE ' + term, url, { headers: { Accept: 'application/json' } });
	const data: { boardAttUrl: string; fileList: { file_org: string; subpath: string; file_save: string }[] } = await notice.json();
	const entry = data.fileList.find((item) => /교육과정\s*시간표.*\.hwp$/i.test(item.file_org));
	if (!entry) throw new Error('Missing CJE HWP: ' + url);
	const attachment = [site + data.boardAttUrl, entry.subpath, entry.file_save].join('/');
	const response = await request('CJE timetable ' + term, attachment);
	return Buffer.from(await response.arrayBuffer());
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [terms = '', folder = 'node_modules/.cache/cje'] = process.argv.slice(2);
	const keys = [...new Set(terms.split(','))].sort();
	for (const key of keys) if (!Object.hasOwn(notices, key)) throw new Error('No CJE notice for ' + key);
	mkdirSync(folder, { recursive: true });
	for (const key of keys) {
		const file = join(folder, key + '.hwp');
		const cached = existsSync(file);
		const bytes = cached ? readFileSync(file) : await download(key);
		// Validate a download before caching it. Use the same timestamp on a replay.
		const result = readTimetable(bytes, key, 0);
		if (!cached) writeFileSync(file, Uint8Array.from(bytes));
		const version = Math.round(statSync(file).mtimeMs);
		for (const locale of ['ko', 'en'] as const) {
			result[locale].version = version;
			const dir = join('static/cje', locale);
			mkdirSync(dir, { recursive: true });
			writeFileSync(join(dir, 'result_' + key + '.json'), JSON.stringify(result[locale]));
		}
		console.log(key + ': ' + result.ko.data.length + ' courses');
	}
	addTerms('cje', keys);
}
