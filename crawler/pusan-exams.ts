import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { read, utils } from 'xlsx';
import { validDay, weekdayOf, type Exam } from '../src/lib/core/exams.ts';
import type { Catalog, Lecture, TimeSlot } from '../src/lib/core/types.ts';
import { request } from './retry.ts';

const ME = 'https://me.pusan.ac.kr/new/';
const notices: Record<string, Partial<Record<Exam, [post: number, attachment: number]>>> = {
	'2026_3': { midterm: [5169, 18631], final: [5249, 19004] }
};
const clean = (text: string) => text.normalize('NFKC').replace(/\s/g, '');

/** The School of Mechanical Engineering publishes rooms in a separate workbook with revised times.
 * Use its own sections (DM), plus the explicitly listed engineering ethics course from 교육인증원.
 * Titles alone are ambiguous: another department also offers 원자로이론 001 with the same professor. */
export function applyExamRows([head, ...rows]: string[][], data: Lecture[], year: string, exam: Exam, source: string) {
	const column = (names: string[]) => head.findIndex((name) => names.includes(clean(name)));
	const columns = [['시험날짜', '날짜'], ['시험시간', '서힘시간'], ['교과목명'], ['분반'], ['강의실'], ['담당교수']].map(column);
	if (columns.includes(-1)) throw new Error('Missing PNU exam columns');
	const courses = data.filter(({ code }) => code?.startsWith('DM') || code === 'ZF1100539');
	const found = new Map<Lecture, TimeSlot>();
	for (const row of rows) {
		const [day, hours, title, groups, room, prof] = columns.map((i) => clean(row[i] ?? ''));
		if (!title) continue;
		const md = /^(\d\d)\.(\d\d)\(([월화수목금토일])\)$/.exec(day);
		const time = /^(\d\d):(\d\d)-(\d\d):(\d\d)$/.exec(hours);
		if (!md || !time || !room || !prof) continue;
		const on = year + '-' + md[1] + '-' + md[2];
		const date = weekdayOf(on), [sh, sm, eh, em] = time.slice(1).map(Number);
		if (!validDay(on) || '월화수목금토일'[date] !== md[3] || sh > 23 || eh > 23 || sm > 59 || em > 59 || sh * 60 + sm >= eh * 60 + em) {
			throw new Error('Invalid PNU exam date or time for ' + title);
		}
		for (const group of groups.split('+')) {
			if (!/^\d{1,3}$/.test(group)) continue;
			const matches = courses.filter((item) => item.group === group.padStart(3, '0') &&
				clean(item.title) === title.replace(/-자유전공$/, '') &&
				item.prof?.some((name) => clean(name).replace(/외\d+명$/, '') === prof));
			if (matches.length !== 1) continue;
			const [lecture] = matches;
			if (found.has(lecture)) throw new Error('Duplicate PNU exam for ' + lecture.code + '-' + lecture.group);
			found.set(lecture, { on, date, sh, sm, eh, em, room });
		}
	}
	for (const [lecture, slot] of found) {
		(lecture.examTimes ??= {})[exam] = [slot];
		(lecture.examSources ??= {})[exam] = source;
	}
	return found.size;
}

export async function addExams(term: string, folder: string, { ko, en }: { ko: Catalog; en: Catalog }) {
	for (const exam of ['midterm', 'final'] as const) {
		const item = notices[term]?.[exam];
		if (!item) continue;
		const [post, attachment] = item;
		const source = ME + 'sub05/sub01_01.php?db=hakbunotice&page_mode=view&seq=' + post;
		const url = ME + 'commonboard/download.php?fileSeq=' + attachment + '&type=hakbunotice';
		const file = join(folder, 'exam_' + attachment + '.xlsx');
		const bytes = existsSync(file) ? readFileSync(file) : new Uint8Array(await (await request('PNU ' + exam, url)).arrayBuffer());
		const book = read(bytes);
		const rows = utils.sheet_to_json<string[]>(book.Sheets[book.SheetNames[0]], { header: 1, raw: false, defval: '' });
		const found = applyExamRows(rows, ko.data, term.slice(0, 4), exam, source);
		if (!found) throw new Error('No matching PNU exams in ' + source);
		if (!existsSync(file)) writeFileSync(file, Uint8Array.from(bytes));
		ko.version = en.version = Math.max(ko.version, Math.round(statSync(file).mtimeMs));
		console.log('PNU ' + term + ' ' + exam + ': ' + found + ' sections');
	}
	ko.data.forEach(({ examTimes, examSources }, i) => {
		if (examTimes) en.data[i].examTimes = examTimes;
		if (examSources) en.data[i].examSources = examSources;
	});
}
