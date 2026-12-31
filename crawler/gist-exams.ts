import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { read, utils } from 'xlsx';
import { weekdayOf, validDay, type Exam } from '../src/lib/core/exams.ts';
import type { Catalog, Lecture, TimeSlot } from '../src/lib/core/types.ts';
import { request } from './retry.ts';

const BOARD = 'https://www.gist.ac.kr/kr/html/sub05/050209.html';
/** The attachments in the revised notices for the undergraduate program. */
const notices: Record<string, Partial<Record<Exam, [post: number, attachment: number]>>> = {
	'2026_3': { midterm: [223893, 84508], final: [224915, 85716] }
};

const two = (n: string) => n.padStart(2, '0');
const clean = (s: string) => s.normalize('NFKC').replace(/[\s·.:-]/g, '').toLowerCase();

/** A cell can include cross-listed subjects, several sections, or a section given only in the title. */
function matches(courses: Map<string, Lecture[]>, codes: string, title: string, teacher: string) {
	const found = new Set<Lecture>();
	for (const [, code, groups] of codes.matchAll(/\b([A-Z]{2,4}\d{4})(?:-(\d{1,2}(?:[,/]\d{1,2})*))?\b/g)) {
		const sections = courses.get(code) ?? [];
		const section = groups ?? /분반\s*(\d+)|(\d+)\s*분반/.exec(title)?.slice(1).find(Boolean);
		const wanted = section?.split(/[,/]/).map(two);
		for (const lecture of sections) {
			if (wanted ? !wanted.includes(lecture.group!) : sections.length !== 1) continue;
			// Some cross-listings point at an unrelated course number. Check a Korean name or title as well.
			const korean = lecture.prof?.filter((name) => /[가-힣]/.test(name));
			if (korean?.length && /[가-힣]/.test(teacher) && !korean.some((name) => clean(teacher).includes(clean(name)))
				&& !clean(title).includes(clean(lecture.title))) continue;
			found.add(lecture);
		}
	}
	return found;
}

const hours = /\b(\d{1,2}):(\d\d)\s*[-~]\s*(\d{1,2}):(\d\d)\b/;

/** Room cells also carry negative declarations. A separately arranged exam is still unknown. */
function sitting(year: string, day: string, block: string, title: string, room: string): TimeSlot | null | undefined {
	if (!room || /별도|자체/.test(room) || /토요일 실시/.test(title)) return;
	const other = /\b(\d{1,2})[./](\d{1,2})\b/.exec(title);
	const override = hours.exec(title);
	if (other && !override) return;
	if (!other && /미실시|과제실시/.test(room)) return null;
	if (/\d:\d/.test(title) && !override) return; // malformed override
	const on = other ? year + '-' + two(other[1]) + '-' + two(other[2]) : day;
	const pm = /\((\d)~(\d):(\d\d)pm\)/i.exec(room);
	const [sh, sm, eh, em] = pm ? [12 + +pm[1], 0, 12 + +pm[2], +pm[3]] : (override ?? hours.exec(block))!.slice(1).map(Number);
	if (!validDay(on) || sh >= 24 || eh >= 24 || sm > 59 || em > 59 || sh * 60 + sm >= eh * 60 + em) return;
	const place = pm ? room.slice(0, pm.index).trim() : room;
	return { on, date: weekdayOf(on), sh, sm, eh, em, ...(!/미실시/.test(place) && { room: place }) };
}

/** The sheet groups columns under merged weekday headings. A time block spans one or two six-row bands. */
export function applyExamRows(rows: string[][], data: Lecture[], year: string, exam: Exam, source: string) {
	const courses = new Map<string, Lecture[]>();
	for (const lecture of data) if (lecture.code) {
		const sections = courses.get(lecture.code) ?? [];
		sections.push(lecture);
		courses.set(lecture.code, sections);
	}
	const header = rows.find((row) => /Monday\(/.test(row[2]));
	if (!header) throw new Error('Missing GIST exam dates');
	let day = '', block = '';
	const dates = header.map((text) => {
		const date = /\((\d{1,2})\.(\d{1,2})\)/.exec(text);
		if (date) day = year + '-' + two(date[1]) + '-' + two(date[2]);
		return day;
	});
	const results = new Map<Lecture, (TimeSlot | null | undefined)[]>();
	for (const [i, row] of rows.entries()) {
		if (row[1] !== 'Crs. No.') continue;
		if (row[0]) block = row[0];
		if (!hours.test(block) || rows[i + 2]?.[1] !== 'Class Title' || rows[i + 5]?.[1] !== 'Room') {
			throw new Error('The GIST exam sheet changed');
		}
		for (let j = 2; j < row.length; j++) {
			if (!row[j]) continue;
			const title = rows[i + 2][j].trim();
			const slot = sitting(year, dates[j], block, title, rows[i + 5][j].trim());
			for (const lecture of matches(courses, row[j], title, rows[i + 1][j])) {
				const list = results.get(lecture) ?? [];
				list.push(slot);
				results.set(lecture, list);
			}
		}
	}
	for (const [lecture, entries] of results) {
		(lecture.examSources ??= {})[exam] = source;
		const slots = entries.filter((x): x is TimeSlot => !!x);
		// A correction may repeat an old cell. Only a unique sitting is unambiguous.
		if (slots.length === 1) (lecture.examTimes ??= {})[exam] = slots;
		else if (entries.every((x) => x === null)) (lecture.examTimes ??= {})[exam] = null;
	}
	return results.size;
}

export async function addExams(term: string, folder: string, { ko, en }: { ko: Catalog; en: Catalog }) {
	for (const exam of ['midterm', 'final'] as const) {
		const item = notices[term]?.[exam];
		if (!item) continue;
		const [post, attachment] = item;
		const source = BOARD + '?mode=V&no=' + post;
		const file = join(folder, 'exam_' + attachment + '.xls');
		const bytes = existsSync(file) ? readFileSync(file) : new Uint8Array(await (
			await request('GIST ' + exam, BOARD + '?mode=D&no=' + post + '&file_id=' + attachment)
		).arrayBuffer());
		const book = read(bytes);
		const rows = utils.sheet_to_json<string[]>(book.Sheets[book.SheetNames[0]], { header: 1, raw: false, defval: '' });
		const found = applyExamRows(rows, ko.data, term.slice(0, 4), exam, source);
		if (!found) throw new Error('No matching sections in ' + source);
		// Notice 224915 moved Probability and Statistics to A 115. Its shared cell in the file still says Oryong Hall.
		if (post === 224915) for (const lecture of ko.data) {
			if (!['MM2701', 'GS2008'].includes(lecture.code ?? '') || clean(lecture.title) !== '확률과통계') continue;
			const slot = lecture.examTimes?.final?.[0];
			if (slot?.room === '오룡관101,103') slot.room = 'A 115';
		}
		if (!existsSync(file)) writeFileSync(file, Uint8Array.from(bytes));
		ko.version = en.version = Math.max(ko.version, Math.round(statSync(file).mtimeMs));
		console.log('GIST ' + term + ' ' + exam + ': ' + found + ' matching sections');
	}
	// toCatalogs builds both languages in the Korean list's order.
	ko.data.forEach(({ examTimes, examSources }, i) => {
		if (examTimes) en.data[i].examTimes = examTimes;
		if (examSources) en.data[i].examSources = examSources;
	});
}
