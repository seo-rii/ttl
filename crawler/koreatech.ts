/**
 * node crawler/koreatech.ts 2026_1,2026_3 [cache]
 *
 * The registration correction guides supersede the initial offerings (including
 * cancellations). The autumn correction sheet omits meeting times, so join the
 * original by course and section. Rooms come separately from the school of
 * mechatronics, and only when the advertised meeting also matches.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import XLSX from 'xlsx';
import type { Catalog, Lecture, TimeSlot } from '../src/lib/core/types.ts';
import { parseTermKey } from '../src/lib/core/terms.ts';
import { englishPlace, mechatronicsRoom } from '../src/schools/koreatech/places.ts';
import { courseType, englishType } from '../src/schools/koreatech/short.ts';
import { request } from './retry.ts';
import { addTerms } from './semesters.ts';

const bulletin = (post: number, file: number) =>
	'https://portal.koreatech.ac.kr/ctt/bb/bulletin?b=16&p=' + post + '&a=fd&fs=' + file;
const mechatronics = (post: number) =>
	'https://www.koreatech.ac.kr/boardDownload.es?mid=a80702000000&bid=0086&list_no=' + post + '&seq=1';
const sources: Record<string, { guide: string; rooms: string; times?: string }> = {
	'2026_1': { guide: bulletin(1551, 3), rooms: mechatronics(55172) },
	'2026_3': { guide: bulletin(1608, 2), rooms: mechatronics(56180), times: bulletin(1601, 5) }
};

type Sheet = (string | number | null)[][];
const clean = (value: unknown) => String(value ?? '').trim();
const compact = (value: unknown) => clean(value).replace(/\s/g, '');
const key = (code: unknown, group: unknown) => compact(code) + '/' + compact(group).padStart(2, '0');

// 학사공지: K-MOOC 교과목별 수강 지정 강좌 안내, 취업전략 교과목 수강 안내.
const planNotices: Record<string, { mooc: number; career: number }> = {
	'2026_1': { mooc: 1553, career: 1535 },
	'2026_3': { mooc: 1607, career: 1599 }
};
const plain = (value: unknown) => clean(value).replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ')
	.replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const termName = (term: string) => term.slice(0, 4) + '학년도 ' + (term.endsWith('_1') ? '1' : '2') + '학기';

export function applyCareerPlans(lectures: Lecture[], term: string, html: string) {
	const body = plain(html);
	if (!body.includes('[취업전략] ' + termName(term))) throw new Error('Unexpected KOREATECH career notice');
	const grading = /성적부여\s*:\s*(S\/U\([^()]+\))/.exec(body)?.[1];
	for (const [, row] of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
		const cells = [...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(([, value]) => plain(value));
		const code = cells.find((value) => /^SHB(?:900|905)$/.test(value));
		const overview = cells.at(-1);
		if (!code || !overview?.includes('취업전략')) continue;
		for (const lecture of lectures) {
			if (lecture.code === code && compact(lecture.title) === compact(cells[0])) {
				lecture.plan = { overview, ...(grading && { grading }) };
			}
		}
	}
}

export function applyMoocPlans(lectures: Lecture[], term: string, html: string, sheet: Sheet) {
	const body = plain(html);
	if (!body.includes(termName(term) + ' K-MOOC 교과목별 수강 지정 강좌') ||
		compact(sheet[0]?.[1]) !== '교과목명' || compact(sheet[1]?.[10]) !== '강좌개요') {
		throw new Error('Unexpected KOREATECH K-MOOC notice');
	}
	const grading = /담당교수가 지정한 제출기한 내 이수증을 제출하지 않는 경우[^()]{0,60}미이수\(U학점\) 처리됨/.exec(body)?.[0];
	// A single section spans several rows of designated courses. The first four
	// columns are vertically merged. Blank rows also occur after cancellations.
	const sections = new Map<Lecture, string[]>();
	let current: string[] | undefined;
	for (const row of sheet.slice(2)) {
		if (row.slice(0, 4).some(clean)) {
			const matches = lectures.filter((lecture) => compact(lecture.title) === compact(row[1]) &&
				lecture.group === clean(row[2]).padStart(2, '0') && lecture.prof?.includes(clean(row[3])));
			current = matches.length === 1 && row[5] !== '폐강' ? [] : undefined;
			if (current) sections.set(matches[0], current);
		}
		const title = plain(row[5]), overview = plain(row[10]).replace(/^강좌\s*개요\s*/, '');
		if (current && title && overview && !/@|https?:|010-\d/.test(overview)) {
			current.push('[' + title + '] ' + overview);
		}
	}
	for (const [lecture, entries] of sections) {
		if (entries.length) lecture.plan = { overview: entries.join('\n\n'), ...(grading && { grading }) };
	}
}

export async function addPlans(catalogs: { ko: Catalog; en: Catalog }, folder: string, term: string) {
	const posts = planNotices[term];
	if (!posts) return;
	for (const kind of ['mooc', 'career'] as const) {
		try {
			const post = posts[kind], path = join(folder, term + '-' + kind);
			const url = 'https://www.koreatech.ac.kr/notice/view.es?board_id=16&mid=a10604030000&post_seq=' + post;
			const cached = existsSync(path + '.html');
			const html = cached ? readFileSync(path + '.html', 'utf8') : await (await request('KOREATECH ' + kind, url, {}, [1000])).text();
			if (kind === 'mooc') {
				const file = path + '.xlsx';
				const saved = existsSync(file);
				const bytes = saved ? readFileSync(file) : Buffer.from(await (await request('KOREATECH K-MOOC', bulletin(post, 1), {}, [1000])).arrayBuffer());
				const sheet = workbook(bytes);
				for (const catalog of Object.values(catalogs)) applyMoocPlans(catalog.data, term, html, sheet);
				if (!saved) writeFileSync(file, Uint8Array.from(bytes));
			} else {
				for (const catalog of Object.values(catalogs)) applyCareerPlans(catalog.data, term, html);
			}
			if (!cached) writeFileSync(path + '.html', html);
		} catch (error) {
			console.warn('Skipping KOREATECH ' + kind + ' plans', error);
		}
	}
}

function workbook(data: Buffer, roomBook = false) {
	// Hancom's spring workbook prefixes SpreadsheetML elements with x:.
	// SheetJS needs those elements in the default namespace for worksheet cells.
	if (roomBook) {
		const zip = XLSX.CFB.read(data, { type: 'buffer' });
		if (zip.FileIndex.some((f: { name: string; content: Buffer }) => f.name === 'workbook.xml' && f.content.toString().includes('<x:workbook'))) {
			for (const file of zip.FileIndex) if (file.name.endsWith('.xml')) {
				const xml = Buffer.from(file.content).toString('utf8').replace('xmlns:x=', 'xmlns=').replace(/<(\/?)x:/g, '<$1');
				file.content = Buffer.from(xml);
				file.size = file.content.length;
			}
			data = XLSX.CFB.write(zip, { type: 'buffer', fileType: 'zip' });
		}
	}
	const book = XLSX.read(data, { type: 'buffer', cellHTML: false });
	const sheet = roomBook ? book.SheetNames.find((name) => /교수별 교과목|설강교과/.test(name)) : book.SheetNames[0];
	if (!sheet) throw new Error('Unknown KOREATECH workbook');
	return XLSX.utils.sheet_to_json<Sheet[number]>(book.Sheets[sheet], { header: 1 });
}

const days = '월화수목금토일';

/** Half-hour slots. 1A starts at 09:00, 1B at 09:30. A second meeting may omit its weekday. */
export function parseTimes(raw: string): TimeSlot[] {
	const text = compact(raw).replace(/\((?:온라인)?\)/g, '');
	if (!text || text === '0') return [];
	let date = -1;
	const minute = (part: string) => 480 + Number(part.slice(0, -1)) * 60 + (part.endsWith('B') ? 30 : 0);
	return text.split(',').map((piece) => {
		const match = /^([월화수목금토일])?(\d{1,2}[AB])(?:~(\d{1,2}[AB]))?$/.exec(piece);
		if (!match) throw new Error('Unknown KOREATECH meeting ' + raw);
		const [, day, first, last = first] = match;
		if (day) date = days.indexOf(day);
		const start = minute(first), end = minute(last) + 30;
		if (date < 0 || start < 540 || end <= start || end > 1440) throw new Error('Invalid KOREATECH meeting ' + raw);
		return { date, sh: Math.floor(start / 60), sm: start % 60, eh: Math.floor(end / 60), em: end % 60 };
	});
}

/** The room list has separate theory and lab columns, using whole periods. */
function locations(rows: Sheet) {
	const map = new Map<string, Map<string, string>>();
	for (const row of rows) {
		if (!/^[A-Z]+\d+$/.test(compact(row[2])) || !row[5]) continue;
		const id = key(row[2], row[5]);
		const rooms = map.get(id) ?? new Map<string, string>();
		for (const column of [10, 12]) {
			const room = compact(row[column + 1]);
			if (!room || !row[column]) continue;
			let day = '';
			for (const part of compact(row[column]).split(',')) {
				const match = /^([월화수목금토일])?(\d+)$/.exec(part);
				if (!match) continue;
				day = match[1] || day;
				if (day) rooms.set(day + Number(match[2]), mechatronicsRoom(room));
			}
		}
		if (rooms.size) map.set(id, rooms);
	}
	if (rows.length && !map.size) throw new Error('Missing KOREATECH classrooms');
	return map;
}

function sections(sheet: Sheet) {
	const start = sheet.findIndex((row) => row.includes('과목코드') && row.includes('분반'));
	if (start < 0) throw new Error('Missing KOREATECH course header');
	const titles = sheet[start].map(compact);
	const fields = ['No.', '교과목명', '과목코드', '분반', '개설학부(과)', '학점', '대표이수구분'];
	if (fields.some((name) => !titles.includes(name))) throw new Error('Unexpected KOREATECH guide fields');
	const records = new Map<string, Record<string, string>>();
	for (const row of sheet.slice(start + 1)) {
		if (!/^\d+$/.test(clean(row[titles.indexOf('No.')]))) continue;
		const item: Record<string, string> = {};
		titles.forEach((name, i) => { if (name) item[name] = clean(row[i]); });
		if (item.특이사항?.includes('폐강')) continue;
		const id = key(item.과목코드, item.분반);
		if (!item.과목코드 || !item.분반 || !item.교과목명 || !item['개설학부(과)'] || !item.학점 || !Number.isFinite(Number(item.학점))) {
			throw new Error('Invalid KOREATECH course ' + id);
		}
		if (records.has(id)) throw new Error('Repeated KOREATECH section ' + id);
		records.set(id, item);
	}
	if (!records.size) throw new Error('Empty KOREATECH guide');
	return records;
}

export function toCatalogs(guide: Sheet, roomSheet: Sheet, initial: Sheet | undefined, numbers: Record<string, number>, version: number) {
	const records = sections(guide);
	const timetable = initial && sections(initial);
	const roomMap = locations(roomSheet);
	const ko: Catalog = { data: [], deptMap: {}, version };
	for (const [id, row] of records) {
		const name = row['개설학부(과)'].replace(/ㆍ/g, '·');
		const dept = numbers[name] ??= Math.max(0, ...Object.values(numbers)) + 1;
		ko.deptMap[dept] = name;
		const original = timetable?.get(id);
		const raw = row.강의시간 ?? (original && compact(original.교과목명) === compact(row.교과목명) ? original.강의시간 : '');
		const time = parseTimes(raw);
		const places = new Set<string>();
		const rooms = roomMap.get(id);
		if (rooms) for (const slot of time) {
			const meeting = new Set<string>();
			for (let hour = slot.sh; hour < slot.eh + slot.em / 60; hour++) {
				const room = rooms.get(days[slot.date] + (hour - 8));
				if (room) { places.add(room); meeting.add(room); }
			}
			if (meeting.size === 1) slot.room = [...meeting][0];
		}
		const prof = (row.담당교수 || '').split(',').map(clean).filter((name) => name && !/^(?:0|미정)$/.test(name));
		const [code, group] = id.split('/');
		ko.data.push({
			code, group, dept, title: row.교과목명, type: courseType(row.대표이수구분), credit: Number(row.학점),
			...(prof.length && { prof }), time, where: [...places].join('\n') || null,
			...(row.수정정원 && +row.수정정원 > 0 && { cap: +row.수정정원 }),
			...(row.수강인원 && /^\d+$/.test(row.수강인원) && { reg: +row.수강인원 })
		});
	}
	if (!ko.data.some((lecture) => lecture.time.length)) throw new Error('No KOREATECH meetings');
	const data = ko.data.map((course): Lecture => ({
		...course, type: englishType(course.type!),
		time: course.time.map((slot) => slot.room ? { ...slot, room: englishPlace(slot.room) } : slot),
		where: course.where?.split('\n').map(englishPlace).join('\n') ?? null
	}));
	return { ko, en: { data, deptMap: ko.deptMap, version } };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [terms = '', folder = 'node_modules/.cache/koreatech'] = process.argv.slice(2);
	mkdirSync(folder, { recursive: true });
	const file = 'src/schools/koreatech/departments.json';
	const numbers: Record<string, number> = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
	const saved: string[] = [];
	for (const term of terms.split(',').filter(Boolean).sort()) {
		parseTermKey(term);
		const links = sources[term];
		if (!links) throw new Error('No KOREATECH guide for ' + term);
		let version = 0;
		const load = async (kind: string, url: string) => {
			const path = join(folder, term + '-' + kind + '.xlsx');
			if (!existsSync(path)) {
				const response = await request('KOREATECH ' + term + ' ' + kind, url);
				const data = new Uint8Array(await response.arrayBuffer());
				if (data[0] !== 0x50 || data[1] !== 0x4b) throw new Error('Expected XLSX from ' + url);
				writeFileSync(path, data);
			}
			version = Math.max(version, Math.round(statSync(path).mtimeMs));
			return workbook(readFileSync(path), kind === 'rooms');
		};
		const guide = await load('guide', links.guide);
		const rooms = await load('rooms', links.rooms);
		const times = links.times ? await load('times', links.times) : undefined;
		const catalogs = toCatalogs(guide, rooms, times, numbers, version);
		await addPlans(catalogs, folder, term);
		for (const locale of ['ko', 'en'] as const) {
			const dir = join('static/koreatech', locale);
			mkdirSync(dir, { recursive: true });
			writeFileSync(join(dir, 'result_' + term + '.json'), JSON.stringify(catalogs[locale]));
		}
		console.log(term + ': ' + catalogs.ko.data.length + ' courses, ' + catalogs.ko.data.filter((r) => r.where).length + ' with rooms');
		saved.push(term);
	}
	if (!saved.length) throw new Error('No terms');
	writeFileSync(file, JSON.stringify(numbers, null, '\t') + '\n');
	addTerms('koreatech', saved);
}
