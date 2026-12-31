import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { read, utils, type WorkSheet } from 'xlsx';
import { validDay, weekdayOf } from '../src/lib/core/exams.ts';
import { validSlot } from '../src/lib/core/lectures.ts';
import type { Catalog, TimeSlot } from '../src/lib/core/types.ts';
import periods from '../src/schools/ewha/exams.json' with { type: 'json' };
import { request } from './retry.ts';

/** 붙임2 (상세) is the section list. 붙임1 (총괄) alone cannot identify a classroom. */
const notices = {
	'2026_1': 'https://www.ewha.ac.kr/ewha/news/notice.do?mode=download&articleNo=361673&attachNo=348305',
	'2026_3': 'https://www.ewha.ac.kr/ewha/news/notice.do?mode=download&articleNo=367123&attachNo=353306'
};

export function addMidterms(catalogs: Record<'ko' | 'en', Catalog>, term: keyof typeof notices, sheet: WorkSheet) {
	const grid = utils.sheet_to_json<string[]>(sheet, { header: 1, raw: false, defval: '' });
	const [year, part] = term.split('_');
	if (!grid[0][0].startsWith(year + '학년도 ' + (part === '1' ? 1 : 2) + '학기 교양과목 중간시험 시간표')
		|| grid[2]?.slice(0, 6).join() !== '시험일,시험시간,학수번호,분반,교과목명,담당교수' || grid[2][9] !== '강의실') {
		throw new Error('Unexpected Ewha exam workbook for ' + term);
	}
	// Only inherit values from explicitly merged cells. A free-standing blank is not the preceding room.
	for (const { s, e } of sheet['!merges'] ?? []) {
		if (s.r < 3 || s.c !== e.c) continue;
		for (let i = s.r + 1; i <= e.r; i++) grid[i][s.c] = grid[s.r][s.c];
	}
	const [from, to] = periods[term].midterm;
	const bySection = new Map(catalogs.ko.data.map((lecture, i) => [lecture.code + '/' + lecture.group, i]));
	const found = new Map<number, TimeSlot>();
	for (const row of grid.slice(3)) {
		const [day, clock, code, group, title, teacher, , , , room] = row.map((v) => v.trim());
		const i = bySection.get(code + '/' + group);
		if (i === undefined) continue;
		const lecture = catalogs.ko.data[i];
		if (lecture.title !== title || !lecture.prof?.includes(teacher)) continue;
		const on = day.split(' ')[0];
		const [, sh, sm, eh, em] = /^(\d{1,2}):(\d\d)~(\d{1,2}):(\d\d)$/.exec(clock) ?? [];
		const slot = { on, date: weekdayOf(on), sh: Number(sh), sm: Number(sm), eh: Number(eh), em: Number(em), ...(room && { room }) };
		if (!validDay(on) || on < from || on > to || !validSlot(slot) || found.has(i)) {
			throw new Error('Invalid Ewha exam for ' + code + '-' + group);
		}
		found.set(i, slot);
	}
	for (const [i, slot] of found) {
		for (const { data } of [catalogs.ko, catalogs.en]) {
			const lecture = data[i];
			lecture.examTimes = { ...lecture.examTimes, midterm: [slot] };
			lecture.examSources = { ...lecture.examSources, midterm: notices[term] };
		}
	}
	return found.size;
}

export async function loadMidterms(catalogs: Record<'ko' | 'en', Catalog>, term: string, folder: string) {
	if (term !== '2026_1' && term !== '2026_3') return;
	// The central notice replaces workbooks after corrections, assigning a new attachment number.
	const attachment = new URL(notices[term]).searchParams.get('attachNo');
	const path = join(folder, 'midterm_' + term + '_' + attachment + '.xlsx');
	const cached = existsSync(path);
	const bytes = cached ? readFileSync(path) : Buffer.from(await (await request('Ewha midterms ' + term, notices[term])).arrayBuffer());
	const book = read(bytes, { type: 'buffer' });
	const matches = addMidterms(catalogs, term, book.Sheets[book.SheetNames[0]]);
	if (!matches) throw new Error('No matching Ewha midterms for ' + term);
	if (!cached) writeFileSync(path, Uint8Array.from(bytes));
	console.log(term + ': ' + matches + ' Ewha midterms');
}
