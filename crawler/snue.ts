/**
 * node crawler/snue.ts 2026_1,2026_3 [cache]
 * Each A/B sheet contains a weekly grid and a separate list of parallel electives.
 * Read the time printed in each class cell. A merged cell's column isn't its period
 * in the elective list. courses.json follows the course tables in graduation.json.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import XLSX from 'xlsx';
import type { Catalog, Lecture } from '../src/lib/core/types.ts';
import courses from '../src/schools/snue/courses.json' with { type: 'json' };
import { building, namedPlace, shortPlace } from '../src/schools/snue/places.ts';
import { DEPARTMENTS, TYPES } from '../src/schools/snue/short.ts';
import { request } from './retry.ts';
import { addTerms } from './semesters.ts';
import { hwpParagraphs } from './cnue-snue-hwp.ts';

const notices: Record<string, number> = { '2026_1': 50971, '2026_3': 54288 };
const normalize = (s: string) => s.normalize('NFKC').replace(/[\s.,·․･・‧:/「」()~-]/g, '').toLowerCase();
const entries = new Map(Object.entries(courses).map(([code, [title, credit, type]]) =>
	[normalize(String(title)), { code, title: String(title), credit: Number(credit), type: String(type) }]));

// Public intensive course notice 51029. Each day in the HWP table has a
// column of times followed by a column of activities. Keep teaching slots
// only. The practical assessment is part of class, not a midterm or final.
export function skiPlan(paragraphs: string[], lecture: Lecture) {
	const heading = paragraphs.find((line) => line.includes('수강생(26-1학기'));
	const teacher = paragraphs.find((line) => line.startsWith('담당교수:'));
	const start = paragraphs.indexOf('스키 강의 세부 일정');
	if (start < 0 || !heading || !normalize(heading).includes(normalize(lecture.title)) ||
		!lecture.prof?.some((prof) => teacher?.endsWith(' ' + prof))) return;
	const weeks: string[] = [];
	const schedule = paragraphs.find((line) => /^1\.\s*일\s*정/.test(line));
	const range = schedule?.match(/2026\.\s*\d+\.\s*\d+\([월화수목금토일]\)\s*[～~]\s*\d+\.\s*\d+\([월화수목금토일]\)/)?.[0].replace(/\s+/g, '');
	for (let i = start + 1; i < paragraphs.length; i++) {
		if (!/^\d일차$/.test(paragraphs[i])) continue;
		const slots: string[] = [];
		let j = i + 1;
		while (/^\d{2}::?\d{2}(?:-(?:\d{2}:\d{2})?)?$/.test(paragraphs[j])) {
			slots.push(paragraphs[j++].replace('::', ':'));
		}
		const lessons = slots.flatMap((slot, k) => {
			const subject = paragraphs[j + k];
			return subject?.includes('스키강습') ? [slot + ' ' + subject] : [];
		});
		if (lessons.length) weeks.push(paragraphs[i] + ' · ' + lessons.join(', '));
	}
	if (weeks.length === 4) return { ...(range && { overview: '스키 강의 세부 일정 · ' + range }), weeks };
}

export async function addIntensivePlan(catalogs: { ko: Catalog; en: Catalog }, term: string, folder: string) {
	if (term !== '2026_1') return;
	const course = (lecture: Lecture) => lecture.code === 'a30212' && lecture.group === 'A';
	const file = join(folder, '51029.hwp');
	try {
		const cached = existsSync(file);
		const url = 'https://portal.snue.ac.kr/common/nttFileDownload.do?fileKey=209390d801bded74d95f26ee48bcbd62&bbsId=1081';
		const bytes = cached ? readFileSync(file) : Buffer.from(await (await request('SNUE 51029', url, {}, [1000])).arrayBuffer());
		const paragraphs = hwpParagraphs(bytes);
		for (const catalog of Object.values(catalogs)) {
			const matches = catalog.data.filter(course);
			if (matches.length !== 1) continue;
			const plan = skiPlan(paragraphs, matches[0]);
			if (!plan) throw new Error('Unexpected SNUE intensive schedule');
			matches[0].plan = plan;
		}
		if (!cached) writeFileSync(file, Uint8Array.from(bytes));
	} catch (error) {
		console.warn('Skipping SNUE intensive course plan', error);
	}
}

function rooms(text: string) {
	let last = '';
	return text.split(',').map(shortPlace).filter(Boolean).map((name) => {
		if (/^\d+$/.test(name) && last) name = last + name;
		last = /^(연강|융합|음|정보|E)/.exec(name)?.[0] ?? '';
		if (!building(name) && name !== '408') throw new Error('Unknown SNUE room: ' + name);
		return name;
	});
}

interface Offering {
	lecture: Lecture;
	locations: Set<string>;
	professors: Set<string>;
}

// A few titles are wrapped onto two lines. Some fall electives have the section
// attached to the title and omit the room. Two spring science labs put it first.
function parseCell(lines: string[]) {
	const [time, ...info] = lines;
	if (info[0] === '미술교육과디지털리터러시' && info[1] === '심화') info.splice(1, 0, 'A');
	const pos = info.findIndex((s) => /(?:^\(?[A-Z]\)?$|\([A-Z]\)$)/.test(s));
	if (pos < 0) throw new Error('Missing SNUE section: ' + lines);
	const header = info.slice(0, pos + 1).join('');
	const group = /([A-Z])\)?$/.exec(header)![1];
	const name = header.replace(/\(?[A-Z]\)?$/, '');
	const spelling: Record<string, string> = {
		스키의과학과공통문화: '스키의과학과공동체문화',
		영재아판별및영제교육: '영재아판별및영재교육',
		사회과교육방법: '초등사회과교육방법',
		현대실천윤리학의문제들: '현대실천윤리학의문제',
		초등라켓형스포츠지도론: '초등라켓스포츠지도론'
	};
	const course = entries.get(normalize(spelling[name] ?? name));
	if (!course) throw new Error('Unknown SNUE course: ' + name);
	const parts = info.slice(pos + 1);
	if (['교양', '교직', '전공', '심화', '심자', '마이크로디그리'].includes(parts[0])) parts.shift();
	if (parts.length === 1 && parts[0].endsWith('E407, 연강403')) parts.splice(0, 1, parts[0].split('E407')[0], 'E407, 연강403');
	if (parts.length === 2 && building(parts[0])) {
		// One fall listing gives two rooms without naming a lecturer.
		if (building(parts[1])) parts.unshift('');
		else parts.reverse();
	}
	if (!parts.length) throw new Error('Incomplete SNUE class: ' + lines);
	const [prof, ...where] = parts;
	const start = Number(time[1]), end = Number(time.at(-1));
	const date = '월화수목금'.indexOf(time[0]);
	if (time.slice(1) !== '12345678'.slice(start - 1, end)) throw new Error('Bad SNUE time: ' + time);
	const dept = /^[cd]/.test(course.code) ? Number(course.code.slice(1, 3)) : 10;
	return {
		lecture: { ...course, group, dept, time: [{ date, sh: 8 + start, sm: start > 4 ? 30 : 0, eh: end + (end > 4 ? 9 : 8), em: end > 4 ? 20 : 50 }] },
		locations: rooms(where.join(',')),
		professors: prof.split(',').map((p) => p.trim()).filter((p) => p && !/^신규(?:강사)?[A-Z]?$/.test(p))
	};
}

export function readWorkbook(bytes: Buffer, term: string, version: number) {
	const book = XLSX.read(bytes, { type: 'buffer' });
	const sections = new Map<string, Offering>();
	const groups = new Map<string, number>();
	for (const grade of '1234') for (const stream of 'AB') {
		const sheet = book.Sheets[grade + stream];
		if (!sheet) throw new Error('Missing SNUE sheet: ' + grade + stream);
		// Excel hides the previous entries under a merged cell. In the fall
		// workbook some still contain an entire class or an obsolete room.
		for (const { s, e } of sheet['!merges'] ?? []) {
			for (let r = s.r; r <= e.r; r++) for (let c = s.c; c <= e.c; c++) {
				if (r !== s.r || c !== s.c) delete sheet[XLSX.utils.encode_cell({ r, c })];
			}
		}
		const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 });
		const header = term.slice(0, 4) + '학년도 ' + (term.endsWith('_1') ? 1 : 2) + '학기';
		// The spring workbook still has old years in the headings of 2A and 4B.
		const label = grade === '1' && stream === 'A' ? header : header.split(' ')[1];
		if (!grid.slice(0, 3).some((row) => row.some((c) => normalize(String(c)).includes(normalize(label))))) {
			throw new Error('Unexpected SNUE semester: ' + term);
		}
		const cells = grid.flat().map((c) => String(c).split(/\r?\n/).map((s) => s.trim()).filter(Boolean))
			.filter((lines) => lines.length >= 3 && /^[월화수목금]\d+$/.test(lines[0]));
		if (!cells.length) throw new Error('Empty SNUE sheet: ' + grade + stream);
		for (const lines of cells) {
			const { lecture, locations, professors } = parseCell(lines);
			// The fourth year still follows the 2023 curriculum.
			if (lecture.title === '교직실무' && Number(term.slice(0, 4)) - Number(grade) + 1 <= 2023) lecture.credit = 2;
			const section = lecture.code + '/' + lecture.group;
			const key = section + '/' + lines[0];
			let item = sections.get(key);
			if (!item) {
				// Different class times sometimes reuse a printed section letter.
				const count = (groups.get(section) ?? 0) + 1;
				groups.set(section, count);
				if (count > 1) lecture.group += '-' + count;
				item = { lecture, locations: new Set(), professors: new Set() };
				sections.set(key, item);
			}
			for (const room of locations) item.locations.add(room);
			for (const prof of professors) item.professors.add(prof);
		}
	}
	const catalog = (locale: 'ko' | 'en'): Catalog => ({
		version,
		deptMap: Object.fromEntries(Object.entries(DEPARTMENTS).map(([id, name]) => [id, name[locale === 'ko' ? 0 : 1]])),
		data: [...sections.values()].map(({ lecture, locations, professors }) => ({
			...lecture, type: locale === 'en' ? TYPES[lecture.type!] : lecture.type,
			where: [...locations].map((room) => namedPlace(room, locale)).join('\n') || null,
			...(professors.size && { prof: [...professors] })
		}))
	});
	return { ko: catalog('ko'), en: catalog('en') };
}

async function download(term: string, file: string) {
	const url = 'https://www.snue.ac.kr/snue/na/ntt/selectNttInfo.do?bbsId=1081&mi=1280&nttSn=' + notices[term];
	const html = await (await request('SNUE ' + term, url)).text();
	const link = /href="(https:\/\/portal\.snue\.ac\.kr\/common\/nttFileDownload\.do\?fileKey=\w+&(?:amp;)?bbsId=1081)"[^>]*>[^<]*시간표[^<]*\.xlsx/i.exec(html);
	if (!link) throw new Error('Missing timetable attachment: ' + url);
	const bytes = new Uint8Array(await (await request('SNUE workbook ' + term, link[1].replace('&amp;', '&'))).arrayBuffer());
	if (bytes[0] !== 80 || bytes[1] !== 75) throw new Error('Expected an Excel workbook: ' + url);
	writeFileSync(file, bytes);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [terms = '', folder = 'node_modules/.cache/snue'] = process.argv.slice(2);
	const keys = [...new Set(terms.split(','))].sort();
	for (const key of keys) if (!Object.hasOwn(notices, key)) throw new Error('No SNUE notice for ' + key);
	mkdirSync(folder, { recursive: true });
	for (const key of keys) {
		const file = join(folder, key + '.xlsx');
		if (!existsSync(file)) await download(key, file);
		const result = readWorkbook(readFileSync(file), key, Math.round(statSync(file).mtimeMs));
		await addIntensivePlan(result, key, folder);
		for (const locale of ['ko', 'en'] as const) {
			const dir = join('static/snue', locale);
			mkdirSync(dir, { recursive: true });
			writeFileSync(join(dir, 'result_' + key + '.json'), JSON.stringify(result[locale]));
		}
		console.log(key + ': ' + result.ko.data.length + ' courses');
	}
	addTerms('snue', keys);
}
