/**
 * DNUE posts one Excel grid per term, with the five weekdays as sheets.
 * node crawler/dnue.ts 2026_1,2026_3 [cache]
 * The grid has no course numbers or credits. courses.json assigns stable local DN numbers
 * and uses the admission-year tables linked from graduation.json. Keep numbers across terms.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import XLSX from 'xlsx';
import type { Catalog, Lecture, TimeSlot } from '../src/lib/core/types.ts';
import courses from '../src/schools/dnue/courses.json' with { type: 'json' };
import { building, namedPlace, shortPlace } from '../src/schools/dnue/places.ts';
import { DEPARTMENTS, TYPES } from '../src/schools/dnue/short.ts';
import { request } from './retry.ts';
import { addTerms } from './semesters.ts';

const announcements: Record<string, number> = { '2026_1': 17768, '2026_3': 18603 };
const site = 'https://www.dnue.ac.kr';
const plain = (value: string) => value.replace(/[\s,·.․]/g, '');
const table = new Map(Object.entries(courses).map(([title, [code, credit, type]]) =>
	[plain(title), { title, code: String(code), credit: Number(credit), type: String(type) }]));

// Variations and typos in the 2026 sheets. Use the curriculum spelling across all meetings.
const variants: Record<string, string> = {
	기하학과기하교욱: '기하학과기하교육', '무용지도법(리듬)': '무용지도법(리듬활동)', '믕악의이해(양악)': '음악의이해(양악)',
	미래사화와진로탐색: '미래사회와진로탐색', 민주시민교론: '민주시민교육론', 생활속물리탐구: '생활속의물리탐구',
	영어교실담화와상오작용: '영어교실담화와상호작용', '인간-동물-식물-자연연합교육': '인간-동물-식물-자연연합교육(HAPNB교육)',
	초등수학교육과정의해: '초등수학교육과정의이해', 초등화학리교육: '초등화학교육', 한국사와셰게문화사: '한국사와세계문화사'
};

const cell = (v: unknown) => String(v ?? '').trim();
const compact = (v: unknown) => cell(v).replace(/\s+/g, '');

interface Offering {
	lecture: Lecture;
	rooms: Set<string>;
	teachers: Set<string>;
}

// The final notices pair physics and chemistry on odd weeks, biology and earth science
// on even weeks. Spring names the topics. Fall lists just the corresponding lab rooms.
const labWeeks: Record<string, 'odd' | 'even'> = {
	미242: 'odd', 미243: 'odd', 미346: 'odd', 미531: 'even', 미438: 'even', 미445: 'even'
};

function blocks(time: TimeSlot[]) {
	const result: TimeSlot[] = [];
	for (const slot of time.sort((a, b) => a.date - b.date || a.sh - b.sh)) {
		const last = result.at(-1);
		if (last && last.date === slot.date && last.eh + 1 === slot.sh && last.week === slot.week && last.room === slot.room) last.eh = slot.eh;
		else result.push({ ...slot });
	}
	return result;
}

export function readWorkbook(bytes: Buffer, term: string, version: number) {
	const book = XLSX.read(bytes, { type: 'buffer' });
	const sections = new Map<string, Offering>();
	for (const [date, day] of [...'월화수목금'].entries()) {
		const sheet = book.Sheets[day];
		if (!sheet) throw new Error('Missing weekday: ' + day);
		const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, range: 0, defval: '' });
		const header = grid.findIndex((r) => compact(r[0]) === '학년');
		if (header < 0) throw new Error('Missing DNUE header: ' + day);
		const periods = Array.from({ length: 9 }, (_, i) => {
			const col = 3 + i * 4;
			const label = compact(grid[header][col]);
			const match = /^(\d)교시\((\d\d?):00~(\d\d?):50\)$/.exec(label);
			if (!match || +match[1] !== i + 1 || +match[2] !== +match[3] || +match[2] !== 9 + i ||
				compact(grid[header + 1][col + 2]) !== '강의실') throw new Error('Unexpected DNUE period: ' + label);
			return { col, hour: +match[2] };
		});
		// An A/B lab can occupy two rows. Expand only the row labels, never the actual class cells.
		for (const { s, e } of sheet['!merges'] ?? []) {
			if (s.c > 2 || s.r <= header + 1) continue;
			for (let i = s.r + 1; i <= e.r; i++) grid[i][s.c] = grid[s.r][s.c];
		}
		for (const row of grid.slice(header + 2)) {
			const grade = /^([1-4])학년$/.exec(compact(row[0]))?.[1];
			const number = compact(row[1]);
			const focus = compact(row[2]).replace(/[AB]$/, '');
			for (const { col, hour } of periods) {
				const rooms = cell(row[col + 2]).split(/\r?\n/).map(shortPlace).filter(Boolean);
				// Two columns for a title, or a vertically merged category followed by several electives.
				const title = compact(row[col + 1]) || compact(row[col]);
				if (!rooms.length && !cell(row[col + 3])) continue;
				if (!grade || !number || !title || !DEPARTMENTS[focus]) throw new Error('Missing DNUE class for ' + day + ' ' + title);
				const suffix = /\(([AB]|[\d,-]+)\)$/.exec(title)?.[1];
				const shared = suffix && /^\d/.test(suffix);
				const group = grade + '-' + (shared ? suffix : number.padStart(2, '0') + (suffix ?? ''));
				const dept = DEPARTMENTS[shared ? '공통' : focus][0];
				const name = title.replace(/\(([AB]|[\d,-]+)\)$/, '')
					.replace(/\((물리|생물|화학|지학|의생활|식생활|역사|지리|가창|이론|기악|음악|세계사|한국사)\)$/, '');
				const course = table.get(plain(variants[name] ?? name));
				if (!course) throw new Error('No curriculum entry for ' + title);
				const key = course.code + '/' + group;
				if (!sections.has(key)) {
					// 교직실무 was two credits through 2023, then split into 교직실무 and 디지털교육.
					const admitted = Number(term.slice(0, 4)) - Number(grade) + 1;
					const credit = course.title === '교직실무' && admitted <= 2023 ? 2 : course.credit;
					sections.set(key, { lecture: { ...course, credit, group, dept, time: [] }, rooms: new Set(), teachers: new Set() });
				}
				const item = sections.get(key)!;
				for (const room of rooms) {
					if (!building(room)) throw new Error('Unknown DNUE classroom: ' + room);
					item.rooms.add(room);
				}
				for (const prof of cell(row[col + 3]).split(/\r?\n/).map(cell).filter(Boolean)) item.teachers.add(prof);
				const { time } = item.lecture;
				if (!time.some((slot) => slot.date === date && slot.sh === hour)) {
					const slot: TimeSlot = { date, sh: hour, sm: 0, eh: hour, em: 50 };
					if (course.title === '자연과학개론') {
						if (rooms.length !== 1 || !labWeeks[rooms[0]]) throw new Error('Unknown science lab: ' + rooms);
						slot.room = rooms[0];
						slot.week = labWeeks[rooms[0]];
					}
					time.push(slot);
				}
			}
		}
	}
	if (!sections.size) throw new Error('Empty DNUE timetable');
	const catalog = (locale: 'ko' | 'en'): Catalog => ({
		version,
		deptMap: Object.fromEntries(Object.values(DEPARTMENTS).map(([id, ko, en]) => [id, locale === 'en' ? en : ko])),
		data: [...sections.values()].map(({ lecture, teachers, rooms }) => ({
			...lecture, type: locale === 'en' ? TYPES[lecture.type!] : lecture.type,
			time: blocks(lecture.time), where: [...rooms].map((room) => namedPlace(room, locale)).join('\n') || null,
			...(teachers.size && { prof: [...teachers] })
		}))
	});
	return { ko: catalog('ko'), en: catalog('en') };
}

async function download(term: string, file: string) {
	const id = announcements[term];
	const url = site + '/kor/CMS/Board/Board.do?board_seq=' + id + '&mCode=MN226&mgr_seq=30&mode=view';
	const html = await (await request('DNUE ' + term, url)).text();
	const link = /href="(\/kor\/ajx_json\/UploadMgr\/downloadRun\.do\?qcode=[\w=+/%-]+)"[^>]*>[^<]*강의시간표[^<]*\.xlsx/i.exec(html);
	if (!link) throw new Error('Missing timetable attachment: ' + url);
	const bytes = new Uint8Array(await (await request('DNUE workbook ' + term, site + link[1])).arrayBuffer());
	if (bytes[0] !== 80 || bytes[1] !== 75) throw new Error('Expected an Excel workbook: ' + url);
	writeFileSync(file, bytes);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [terms = '', folder = 'node_modules/.cache/dnue'] = process.argv.slice(2);
	const keys = [...new Set(terms.split(','))].sort();
	for (const key of keys) if (!Object.hasOwn(announcements, key)) throw new Error('No DNUE notice for ' + key);
	mkdirSync(folder, { recursive: true });
	for (const key of keys) {
		const file = join(folder, key + '.xlsx');
		if (!existsSync(file)) await download(key, file);
		const result = readWorkbook(readFileSync(file), key, Math.round(statSync(file).mtimeMs));
		for (const locale of ['ko', 'en'] as const) {
			const dir = join('static/dnue', locale);
			mkdirSync(dir, { recursive: true });
			writeFileSync(join(dir, 'result_' + key + '.json'), JSON.stringify(result[locale]));
		}
		console.log(key + ': ' + result.ko.data.length + ' courses');
	}
	addTerms('dnue', keys);
}
