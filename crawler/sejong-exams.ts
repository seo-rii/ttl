import { inflateSync } from 'node:zlib';
import { validDay, weekdayOf } from '../src/lib/core/exams.ts';
import { validSlot } from '../src/lib/core/lectures.ts';
import { parseTermKey } from '../src/lib/core/terms.ts';
import type { Lecture, TimeSlot } from '../src/lib/core/types.ts';

/** Sejong prints both exam tables on p.23 of the course handbook. These PDFs use
 * Flate streams and Identity-H glyphs with ToUnicode mappings. Read just that
 * page, without a PDF viewer or optional executables on the import machine. */
export function handbookText(pdf: Buffer) {
	const data = pdf.toString('latin1');
	const pages = [...data.matchAll(/^(\d+) 0 obj\s*<<\s*\/Type \/Page\b[^>]*?\/Contents (\d+) 0 R/gm)];
	const stream = (id: string) => {
		const start = data.indexOf('\n' + id + ' 0 obj\n');
		const begin = data.indexOf('\nstream\n', start);
		const end = data.indexOf('\nendstream', begin);
		if (start < 0 || begin < 0 || end <= begin || !data.slice(start, begin).includes('/FlateDecode')) {
			throw new Error('Missing Sejong handbook stream ' + id);
		}
		return inflateSync(Uint8Array.from(pdf.subarray(begin + 8, end)), { maxOutputLength: 3_000_000 }).toString('latin1');
	};
	if (!data.startsWith('%PDF-') || !pages[22]) throw new Error('Missing Sejong exam page');
	const content = stream(pages[22][2]);
	const fonts = new Map<string, Map<number, number>>();
	for (const [, font, id] of data.matchAll(/\/Name \/(F\d+)\s+[^>]*?\/ToUnicode (\d+) 0 R/g)) {
		const map = new Map<number, number>();
		for (const entry of stream(id).matchAll(/^<([\da-f]{4})> <([\da-f]{4})>(?: <([\da-f]{4})>)?$/gim)) {
			const first = parseInt(entry[1], 16), last = entry[3] ? parseInt(entry[2], 16) : first;
			const start = parseInt(entry[3] ?? entry[2], 16);
			for (let i = first; i <= last; i++) map.set(i, start + i - first);
		}
		fonts.set(font, map);
	}
	let text = '';
	for (const [, font, block] of content.matchAll(/BT\s+\/(F\d+)[^[]*\[([^\]]*)\]TJ\s+ET/g)) {
		const glyphs = fonts.get(font);
		if (!glyphs) throw new Error('Missing Sejong handbook font ' + font);
		for (const [, hex] of block.matchAll(/<([a-f\d]+)>/gi)) {
			for (let i = 0; i < hex.length; i += 4) {
				const code = glyphs.get(parseInt(hex.slice(i, i + 4), 16));
				if (code === undefined) throw new Error('Unmapped Sejong handbook glyph');
				text += String.fromCharCode(code);
			}
		}
	}
	return text.replace(/\s/g, '');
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
