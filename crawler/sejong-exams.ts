import { hwpPdfRuns } from './hwp-pdf.ts';
import { validDay, weekdayOf } from '../src/lib/core/exams.ts';
import { validSlot } from '../src/lib/core/lectures.ts';
import { parseTermKey } from '../src/lib/core/terms.ts';
import type { Lecture, TimeSlot } from '../src/lib/core/types.ts';

/** Sejong prints both exam tables on p.23 of the course handbook. */
export function handbookText(pdf: Buffer) {
	const [page] = hwpPdfRuns(pdf, 22);
	if (!page) throw new Error('Missing Sejong exam page');
	return page.map((run) => run.text).join('').replace(/\s/g, '');
}

type Schedule = Pick<Lecture, 'examTimes' | 'examSources'>;
const categories: Record<string, string> = {
	공필: '공통교양필수', 균필: '균형교양필수', 기필: '학문기초교양필수', 교선: '교양선택'
};
const key = (type: string, title: string, credit: number) => [type, title.replace(/\s/g, ''), credit].join('/');
const time = /\d{1,2}\.\d{1,2}\.\(.\)\d\d:\d\d[~-]\d\d:\d\d/.source;
const examRow = new RegExp('^(공필|균필|기필|교선)(.+?)([13])(-|' + time + ')(' + time + ')(.*)$');

function sitting(text: string, year: number, month: number): TimeSlot[] | null {
	if (text === '-') return null;
	const match = /^(\d{1,2})\.(\d{1,2})\.\(([월화수목금토일])\)(\d\d):(\d\d)[~-](\d\d):(\d\d)$/.exec(text);
	if (!match || +match[1] !== month) throw new Error('Unexpected Sejong exam date ' + text);
	const on = [String(year), match[1].padStart(2, '0'), match[2].padStart(2, '0')].join('-');
	const [sh, sm, eh, em] = match.slice(4).map(Number);
	const slot = { on, date: '월화수목금토일'.indexOf(match[3]), sh, sm, eh, em };
	if (!validDay(on) || weekdayOf(on) !== slot.date || !validSlot(slot)) throw new Error('Invalid Sejong exam ' + text);
	return [slot];
}

/** 본교 e-러닝 교양 과목. The handbook publishes a common time for the eligible
 * sections. A dash marks an omitted exam. If several sittings are printed without
 * a section assignment, link to the table and leave the time undecided. */
export function examTable(text: string, term: string, source: string) {
	const { year, term: part } = parseTermKey(term);
	const body = text.replace(/\s/g, '').split('구분과목학점중간고사기말고사수강대상')[1]?.split('바.집현캠퍼스')[0];
	if (!body || (part !== 1 && part !== 3)) throw new Error('Missing Sejong exam table for ' + term);
	const table = new Map<string, Schedule>();
	for (const row of body.split(/(?=공필|균필|기필|교선)/)) {
		const match = examRow.exec(row);
		if (!match) throw new Error('Unknown Sejong exam row ' + row);
		const [, category, title, credit, mid, end, extra] = match;
		const id = key(categories[category], title, Number(credit));
		if (table.has(id)) throw new Error('Duplicate Sejong exam row ' + id);
		const midterm = sitting(mid, year, part === 1 ? 4 : 10);
		const final = sitting(end, year, part === 1 ? 6 : 12);
		table.set(id, {
			examSources: { midterm: source, final: source },
			examTimes: /\d+:\d+/.test(extra) ? { midterm } : { midterm, final }
		});
	}
	return (row: Record<string, string>) => {
		if (row.사이버강좌?.replace(/\s/g, '') !== '본교e-러닝강의') return;
		return table.get(key(row.이수구분, row.교과목명, Number(row.학점)));
	};
}
