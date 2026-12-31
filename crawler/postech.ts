/**
 * Both languages of POSTECH's public course list, https://plms.postech.ac.kr/local/ubion/course/lists.php.
 * Run `node crawler/postech.ts 2026_3,2026_4,2027_1 [cache]`. Use a fresh folder to update a term.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Locale } from '../src/lib/core/preferences.ts';
import { parseTermKey } from '../src/lib/core/terms.ts';
import type { Catalog, Lecture, TimeSlot } from '../src/lib/core/types.ts';
import { englishPlace } from '../src/schools/postech/places.ts';
import { englishType } from '../src/schools/postech/short.ts';
import { request } from './retry.ts';
import { addTerms } from './semesters.ts';
import { fillSyllabi, planLimit } from './syllabus-exams.ts';

const SITE = 'https://plms.postech.ac.kr/local/ubion/course/lists.php';
const TERMS = ['', '10', '11', '20', '21'];

interface Page {
	departments: Record<string, string>;
	last: number;
	table: string;
}

/** Keep just the public search options and table. The language of the site follows Accept-Language;
 * its "lang" field is for the language of instruction. */
function pageOf(html: string, year: string, semester: string): Page {
	for (const [field, value] of Object.entries({ year, semester })) {
		const select = html.split(`<select name="${field}"`)[1]?.split('</select>')[0];
		if (!select || !new RegExp(`<option value="${value}"\\s+selected`).test(select)) throw new Error(`Expected ${field} ${value}`);
	}
	const options = html.split('<select name="dept"')[1]?.split('</select>')[0];
	const table = /<tbody>([\s\S]*?)<\/tbody>/.exec(html)?.[1];
	if (!options || !table) throw new Error('No department list or course table');
	const departments = Object.fromEntries(Array.from(options.matchAll(/<option value="(\d+)"[^>]*>([^<]+)</g), ([, id, name]) => [id, name]));
	const last = Math.max(1, ...Array.from(html.matchAll(/data-pagenum="(\d+)"/g), ([, n]) => Number(n)));
	return { departments, last, table };
}

/** Only the department filter identifies who offers a section, so use it in one language and
 * match the resulting sections to the entire list in the other by the number in their syllabus link. */
export async function download(term: string, folder: string) {
	const { year, term: part } = parseTermKey(term);
	const semester = TERMS[part];
	const pages = async (locale: Locale, dept = '') => {
		const list: Page[] = [];
		for (let page = 1; page <= (list[0]?.last ?? 1); page++) {
			const query = new URLSearchParams({ year: String(year), semester, page: String(page), dept });
			const file = join(folder, `${term}_${locale}_${dept}_${page}.json`);
			if (!existsSync(file)) {
				await new Promise((resolve) => setTimeout(resolve, 650));
				const response = await request(`POSTECH ${term} ${locale} ${dept} ${page}`, `${SITE}?${query}`, { headers: { 'accept-language': locale } });
				const data = pageOf(await response.text(), String(year), semester);
				writeFileSync(file, JSON.stringify(data));
			}
			list.push(JSON.parse(readFileSync(file, 'utf8')));
		}
		return list;
	};
	const en = await pages('en');
	const ko = await pages('ko');
	const byDept: Record<string, Page[]> = {};
	for (const id of Object.keys(ko[0].departments)) byDept[id] = await pages('ko', id);
	return { ko, en, byDept };
}

interface Row {
	id: string;
	code: string;
	group: string;
	title: string;
	type: string;
	time: string;
	where: string;
	credit: number;
	prof: string;
}

const plain = (html: string) => html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/?a\b[^>]*>/gi, '')
	.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').trim();

/** PLMS's three numbers are hours of lectures, hours of practice and credits. */
export function readRows(table: string): Row[] {
	if (table.includes('조회된 강좌가 없습니다')) return [];
	const rows = Array.from(table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi), ([, row]) => {
		const id = /lists_view\.php\?[^"]*?\bid=(\d+)/.exec(row)?.[1];
		const cells = Array.from(row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi), ([, cell]) => plain(cell));
		const [code, group, title, type, , time, where, hours, , , prof] = cells;
		const credit = Number(hours?.split('-')[2]);
		// A non-course project in spring 2026 has a PLMS page but no code, section, type, hours or credits.
		if (cells.length === 11 && id && !code && !group && !type && !time && !hours) return null;
		if (cells.length !== 11 || !id || !code || !group || !Number.isFinite(credit)) throw new Error('Unexpected PLMS course row for ' + code);
		return { id, code, group, title, type, time, where, credit, prof };
	});
	if (!rows.length) throw new Error('No PLMS course rows');
	return rows.filter((row) => row !== null);
}

/** Each line can have several days, as in "화, 목 / 14:00 ~ 14:50". */
export function parseTimes(text: string): TimeSlot[] {
	if (!text.trim()) return [];
	return text.trim().split('\n').flatMap((line) => {
		const match = /^([월화수목금토일](?:,\s*[월화수목금토일])*)\s*\/\s*(\d\d?):(\d\d)\s*~\s*(\d\d?):(\d\d)\s*\/?$/.exec(line.trim());
		if (!match) throw new Error('Unknown PLMS meeting: ' + line);
		const [sh, sm, eh, em] = match.slice(2).map(Number);
		if (sh > 23 || eh > 24 || sm > 59 || em > 59 || (eh === 24 && em) || sh * 60 + sm >= eh * 60 + em) {
			throw new Error('Invalid PLMS meeting: ' + line);
		}
		// The five-minute slot at one in the morning is a placeholder for labs such as CHEM104.
		if (sh === 1 && sm === 0 && eh === 1 && em === 5) return [];
		return match[1].split(/,\s*/).map((day) => ({ date: '월화수목금토일'.indexOf(day), sh, sm, eh, em }));
	});
}

const rowsOf = (pages: Page[]) => pages.flatMap(({ table }) => readRows(table));

export function toCatalogs({ ko, en, byDept }: Awaited<ReturnType<typeof download>>, numbers: Record<string, number>, version: number): Record<Locale, Catalog> {
	const offerings = rowsOf(ko);
	const english = new Map(rowsOf(en).map((row) => [row.id, row]));
	if (new Set(offerings.map((row) => row.id)).size !== offerings.length || english.size !== offerings.length) {
		throw new Error('Duplicate or missing sections in the PLMS course lists');
	}
	const departments = new Map<string, string>();
	for (const [id, pages] of Object.entries(byDept)) {
		for (const row of rowsOf(pages)) departments.set(row.id, id);
	}
	for (const name of Object.values(ko[0].departments).sort()) numbers[name] ??= Math.max(0, ...Object.values(numbers)) + 1;
	const sections = new Set<string>();
	const repeated = new Set<string>();
	for (const row of offerings) {
		const key = row.code + '-' + row.group;
		if (sections.has(key)) repeated.add(key);
		sections.add(key);
		const other = english.get(row.id);
		if (!departments.has(row.id) || !other || row.code !== other.code || row.group !== other.group) {
			throw new Error('Incomplete PLMS catalogs for ' + key);
		}
	}
	const convert = (locale: Locale): Catalog => {
		const deptMap: Record<string, string> = {};
		const data = offerings.map((row): Lecture => {
			const id = departments.get(row.id)!;
			const department = ko[0].departments[id];
			const dept = numbers[department];
			const other = locale === 'en' ? english.get(row.id) : undefined;
			deptMap[dept] = (other && plain(en[0].departments[id] ?? '')) || department;
			const prof = other?.prof || row.prof;
			const rooms = row.where.split('\n').map((room) => room.trim().replace(/^"(.*)"$/, '$1')).filter(Boolean);
			// Distinct topics can share even a section number, as with CITE700B-01 in 2026 fall.
			const group = repeated.has(row.code + '-' + row.group) ? row.group + '/' + row.id : row.group;
			return {
				code: row.code, group, dept, kcode: row.id,
				title: other?.title || row.title,
				type: locale === 'en' ? englishType(row.type) : row.type,
				...(prof && { prof: [prof] }),
				where: [...new Set(other ? rooms.map(englishPlace) : rooms)].join('\n') || null,
				time: parseTimes(row.time),
				credit: row.credit
			};
		});
		return { data, deptMap, version };
	};
	return { ko: convert('ko'), en: convert('en') };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [terms = '', folder = 'node_modules/.cache/postech'] = process.argv.slice(2);
	mkdirSync(folder, { recursive: true });
	const departments = 'src/schools/postech/departments.json';
	const numbers: Record<string, number> = existsSync(departments) ? JSON.parse(readFileSync(departments, 'utf8')) : {};
	const saved: string[] = [];
	for (const term of terms.split(',').filter(Boolean).sort()) {
		const cached = existsSync(join(folder, term + '_en__1.json'));
		const pages = await download(term, folder);
		const version = Math.round(statSync(join(folder, term + '_en__1.json')).mtimeMs);
		const catalogs = toCatalogs(pages, numbers, version);
		if (!catalogs.ko.data.length) {
			console.log(term + ': no courses');
			continue;
		}
		await fillSyllabi('postech', term, catalogs, join(folder, 'syllabi'), planLimit(cached));
		for (const locale of ['ko', 'en'] as const) {
			const dir = join('static/postech', locale);
			mkdirSync(dir, { recursive: true });
			writeFileSync(join(dir, 'result_' + term + '.json'), JSON.stringify(catalogs[locale]));
		}
		console.log(term + ': ' + catalogs.ko.data.length + ' courses');
		saved.push(term);
	}
	if (!saved.length) throw new Error('No courses');
	writeFileSync(departments, JSON.stringify(numbers, null, '\t') + '\n');
	addTerms('postech', saved);
}
