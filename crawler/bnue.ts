/**
 * node crawler/bnue.ts 2026_1,2026_3 [cache]
 *
 * BNUE's year grids do not list credits or course numbers. courses.json uses stable
 * local BN numbers and the admission-year credit tables at
 * https://www.bnue.ac.kr/content/life03_04 (including the 1.5-credit practice courses).
 * Keep the same number when a section changes its spelling or its concentration.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import XLSX from 'xlsx';
import type { Catalog, Lecture, TimeSlot } from '../src/lib/core/types.ts';
import courses from '../src/schools/bnue/courses.json' with { type: 'json' };
import periods from '../src/schools/bnue/exams.json' with { type: 'json' };
import { building, namedPlace, shortPlace } from '../src/schools/bnue/places.ts';
import { DEPARTMENTS, TYPES } from '../src/schools/bnue/short.ts';
import { request } from './retry.ts';
import { addTerms } from './semesters.ts';

const announcements: Record<string, number> = { '2026_1': 44397, '2026_3': 44428 };
const electives: Record<string, number> = { '2026_1': 44398, '2026_3': 44429 };
const site = 'https://www.bnue.ac.kr';
const days = '월화수목금';
const compact = (s: unknown) => String(s ?? '').replace(/\s+/g, '');
const keyOf = (title: string) => compact(title).replace(/Ⅱ/g, '2').replace(/Ⅰ/g, '1').toLowerCase();
const table = new Map(Object.entries(courses).map(([title, [code, credit, type]]) =>
	[keyOf(title), { title, code: String(code), credit: Number(credit), type: String(type) }]));

// When the timetable still says 신규 or 강사, use the same section in the
// elective notice (44398) or the fall final-exam list (44444). The exam rooms
// and periods are unrelated to the regular timetable.
const confirmed: Record<string, string> = {
	'2026_1/라인댄스워크숍/1-A': '이경림', '2026_1/역사의이해/1-E': '최희정', '2026_1/스포츠심리학/4-06': '박철용',
	'2026_3/교육학개론/1-13': '배지현', '2026_3/교육과정/2-03': '최류미', '2026_3/교육과정/2-11': '최류미',
	'2026_3/교육과정/2-12': '최류미', '2026_3/초등윤리교재연구/3-03': '지현아', '2026_3/초등윤리교재연구/3-10': '지현아'
};

// Some headings wrap across lines. A second heading can occur between two groups
// of electives in the same cell, and a course can have no room yet.
const headers = new Set([
	'다문화글로벌/', '다문화및', '정서적역량과공감', '공동체리더십', '공동체', '리더십', '역량',
	'추가블록', '자기관리역량', '의사소통및자기관리역량', '의사소통역량', '교직인성및전문성개발역량',
	'교직블록', '교양블록', '교직', '교양', '블록'
]);
const label = (line: string) => /^\(?([월화수목금])([1-9]+)\)?$/.exec(line);
const titleParts = (line: string) => /^(.*?)(?:\(([A-Z]?|택1)\))?$/.exec(line)!;

function titleKey(line: string, grade: number, term: string) {
	const key = keyOf(titleParts(line)[1]);
	if (key === '교육용프로그래밍') return '교육용프로그래밍언어';
	if (key === '초등국어연습') return '초등국어교육연습';
	if (key === '음악실기' && term === '2026_1') return '음악실기1';
	// The 2nd-year grid drops or misprints the numeral for two groups. The
	// corresponding sections are listed as I in the fall exam notice (44444).
	if (term === '2026_3' && grade === 2 && /^초등수학교재연구2?$/.test(key)) return '초등수학교재연구1';
	if (term === '2026_3' && grade === 1 && key === '체육실기1') return '체육실기2';
	return key;
}

function slot(date: number, period: number, end: number): TimeSlot {
	if (date < 0 || date > 4 || period < 1 || end > 9 || end < period) throw new Error('Invalid BNUE time');
	return { date, sh: 8 + period, sm: 0, eh: 8 + end, em: 50 };
}

function readCell(text: string, grade: number, term: string, focus: string, time: TimeSlot, address: string) {
	const lines = text.split('\n').map((s) => s.trim()).filter((s) => s && !headers.has(compact(s)));
	// Two overlapping fall PE sections have the instructor, combined time and gym
	// only. The 1st-year curriculum places PE II in fall for both concentrations.
	if (term === '2026_3' && grade === 1 && lines.join('|') === '김동환|수456|체조실') lines.unshift('체육실기2');
	const results: Lecture[] = [];
	let i = 0;
	while (i < lines.length) {
		let explicit = label(lines[i]);
		if (explicit) i++;
		const raw = lines[i++];
		const course = table.get(titleKey(raw, grade, term));
		if (!course) throw new Error('Unknown BNUE course at ' + address + ': ' + raw);
		// The elective list (44429) identifies the unlettered Friday section as C.
		const section = term === '2026_3' && raw === '생활경제()' ? 'C' : titleParts(raw)[2];
		const letter = section && section !== '택1' ? section : '';
		// Music practice is drawn on individual rows, but the registration
		// sheets (44398, 44429) allow choosing a lettered section by track.
		const shared = focus === '공통' || /^음악실기[12]$/.test(course.title);
		const dept = DEPARTMENTS[shared ? '공통' : focus][0];
		const group = grade + '-' + (shared ? letter || 'A' : String(dept).padStart(2, '0') + letter);
		const teachers = new Set<string>(), rooms = new Set<string>();
		while (i < lines.length) {
			const next = lines[i];
			if (table.has(titleKey(next, grade, term))) break;
			const stamp = label(next);
			if (stamp && i + 1 < lines.length && table.has(titleKey(lines[i + 1], grade, term))) break;
			i++;
			if (stamp) {
				explicit = stamp;
				continue;
			}
			// Some cells run the teacher and number together, or repeat the room.
			const tokens = next.replace(/^([가-힣]+)(\d{4,5})$/, '$1/$2').replace(/\(팀티칭\)/g, '').split(/[/,]/);
			for (const token of tokens.map((v) => v.trim()).filter(Boolean)) {
				if (building(token)) rooms.add(shortPlace(token));
				else if (/^(신규(교수|강사)?\d*|강사)$/.test(token)) continue;
				else if (/^[가-힣]{2,4}$|^[a-zA-Z .-]+$/.test(token)) teachers.add(token);
				else throw new Error('Unknown BNUE instructor or room at ' + address + ': ' + token);
			}
		}
		const instructor = confirmed[[term, course.title, group].join('/')];
		if (!teachers.size && instructor) teachers.add(instructor);
		// "제1체육관/13105" is one classroom. Keep separately named studios.
		if (rooms.has('13105')) rooms.delete('제1체육관');
		const meeting = explicit ? slot(days.indexOf(explicit[1]), +explicit[2][0], Number(explicit[2].at(-1))) : time;
		results.push({
			...course, group, dept, time: [meeting], where: [...rooms].join('\n') || null,
			...(teachers.size && { prof: [...teachers] })
		});
	}
	return results;
}

const finalNotices: Record<string, number> = { '2026_1': 44421, '2026_3': 44444 };

const examTitle = (value: string) => keyOf(value).replace(/^창의융합1\((.+)\)$/, '$1').replace(/[·․]/g, '');

// The spring workbook gives clock times, the fall workbook gives periods.
// Notice 44421 explicitly confirms the 09:00–09:50 through 17:00–17:50 grid.
export function addFinals(lectures: Lecture[], bytes: Buffer, term: string) {
	const spring = term === '2026_1';
	const book = XLSX.read(bytes, { type: 'buffer' });
	const sheet = book.Sheets[spring ? '2026-1' : '2026-2'];
	if (!sheet || !Object.hasOwn(finalNotices, term)) throw new Error('Wrong BNUE exam term: ' + term);
	const [from, to] = periods[term as keyof typeof periods].final;
	const grid = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, raw: false, defval: '' });
	const columns = grid.shift()!.map(compact);
	const column = (name: string) => {
		const i = columns.indexOf(name);
		if (i === -1) throw new Error('Missing BNUE exam column: ' + name);
		return i;
	};
	const grade = column(spring ? '개설학년' : '학년');
	const title = column(spring ? '교과목명' : '교과목');
	const teacher = column(spring ? '담당교수성명' : '담당교수');
	const section = column('분반'), on = column('시험일자'), room = column('고사실');
	const clock = spring ? column('시험시간') : -1;
	const start = spring ? -1 : column('시작교시'), end = spring ? -1 : column('종료교시');
	const regular = spring ? column('강의시간') : -1;
	const found = new Map<Lecture, TimeSlot | null>();
	for (const row of grid) {
		const day = compact(row[on]).replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3');
		const date = (new Date(day + 'T00:00:00Z').getUTCDay() + 6) % 7;
		if (!(date < 5) || day < from || day > to) continue;
		const clockTime = /^(\d{1,2}):{1,2}00~(\d{1,2}):50$/.exec(compact(row[clock]));
		if (spring && !clockTime) continue;
		const first = spring ? Number(clockTime![1]) - 8 : Number(row[start]);
		const last = spring ? Number(clockTime![2]) - 8 : Number(row[end]);
		if (!Number.isInteger(first) || !Number.isInteger(last) || first < 1 || last < first || last > 9) continue;
		const name = examTitle(row[title]);
		const year = compact(row[grade]).replace(/학년$/, '');
		const label = compact(row[section]);
		// In spring '윤리(B)' can mean 윤리교육과 or the shared elective B.
		// The course's catalog department tells which section identifier to use.
		const detail = /^(.*?)\(([A-Z])\)$/.exec(label);
		const focus = (detail?.[1] ?? label).replace('초등특수·유아', '특수유아');
		const dept = DEPARTMENTS[focus]?.[0];
		const letter = detail?.[2] ?? label;
		const candidates = lectures.filter((l) => {
			if (examTitle(l.title) !== name) return false;
			const id = l.dept === DEPARTMENTS.공통[0] ? letter : dept && String(dept).padStart(2, '0');
			return id && l.group === year + '-' + id;
		});
		if (candidates.length !== 1) continue;
		const lecture = candidates[0];
		const staff = compact(row[teacher]);
		const agrees = lecture.prof?.some((p) => compact(p) === staff || (p === 'Nate' && staff === 'NateKendall'));
		// 44444 names both B and E in its correction, even though E's teacher differs.
		const corrected = !spring && name === '철학과윤리의이해' && label === 'E';
		if (!agrees && !corrected) {
			// A missing instructor in the year grid requires exact agreement on the weekly slot instead.
			if (lecture.prof?.length || !spring) continue;
			if (!lecture.time.some((t) => compact(row[regular]) === days[t.date] + '(' + (t.sh - 8) + '~' + (t.eh - 8) + ')')) continue;
		}
		// 44421 changes the social studies section's room after the attached sheet.
		const place = spring && name === '초등수학과교육론' && focus === '사회' ? '8111' : compact(row[room]);
		if (!building(place)) continue;
		const exam = { ...slot(date, first, last), on: day, room: place };
		found.set(lecture, found.has(lecture) ? null : exam);
	}
	for (const [lecture, exam] of found) if (exam) lecture.examTimes = { final: [exam] };
}

export function readWorkbook(bytes: Buffer, term: string, version: number, finals?: Buffer) {
	const book = XLSX.read(bytes, { type: 'buffer' });
	const lectures: Lecture[] = [];
	const seen = new Set<string>();
	for (let grade = 1; grade <= 4; grade++) {
		const name = grade + '학년';
		const sheet = book.Sheets[name];
		if (!sheet) throw new Error('Missing BNUE sheet: ' + name);
		const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, range: 0, defval: '' });
		const heading = term.slice(0, 4) + '학년도' + (term.endsWith('_1') ? '1' : '2') + '학기' + name;
		if (!grid[0].some((v) => compact(v).startsWith(heading))) throw new Error('Wrong BNUE term or grade: ' + name);
		const header = grid.findIndex((r) => r.some((v) => compact(v) === '심화과정'));
		const start = grid[header]?.findIndex((v) => compact(v) === '월') ?? -1;
		if (start < 1) throw new Error('Missing BNUE weekday header: ' + name);
		for (let k = 0; k < 45; k++) {
			const day = days[Math.floor(k / 9)];
			if ((k % 9 === 0 && compact(grid[header][start + k]) !== day) || Number(grid[header + 1][start + k]) !== k % 9 + 1) {
				throw new Error('Unexpected BNUE period: ' + name + ' ' + day);
			}
		}
		const spans = new Map((sheet['!merges'] ?? []).map(({ s, e }) => [XLSX.utils.encode_cell(s), e]));
		const concentrations = new Set<string>();
		for (let r = header + 2; r < grid.length; r++) {
			const row = grid[r];
			const focus = compact(row[start - 1]).replace(/^초등/, '').replace(/\d+$/, '');
			if (!focus && row.every((v) => !compact(v))) continue;
			if (!DEPARTMENTS[focus] || concentrations.has(focus)) throw new Error('Unexpected BNUE concentration: ' + focus);
			concentrations.add(focus);
			for (let k = 0; k < 45; k++) {
				const c = start + k;
				if (!compact(row[c])) continue;
				const address = XLSX.utils.encode_cell({ r, c });
				const end = spans.get(address) ?? { r, c };
				const time = slot(Math.floor(k / 9), k % 9 + 1, k % 9 + 1 + end.c - c);
				const section = end.r > r ? '공통' : focus;
				for (const lecture of readCell(String(row[c]), grade, term, section, time, name + ' ' + address)) {
					const id = lecture.code + '/' + lecture.group;
					if (seen.has(id)) throw new Error('Repeated BNUE section ' + id + ' at ' + name + ' ' + address);
					seen.add(id);
					lectures.push(lecture);
				}
			}
		}
		if (concentrations.size !== Object.keys(DEPARTMENTS).length - 1) throw new Error('Incomplete BNUE sheet: ' + name);
	}
	if (!lectures.length) throw new Error('Empty BNUE timetable');
	if (finals) addFinals(lectures, finals, term);
	const catalog = (locale: 'ko' | 'en'): Catalog => ({
		version,
		deptMap: Object.fromEntries(Object.values(DEPARTMENTS).map(([id, ko, en]) => [id, locale === 'en' ? en : ko])),
		data: lectures.map((lecture) => ({
			...lecture, type: locale === 'en' ? TYPES[lecture.type!] : lecture.type,
			where: lecture.where?.split('\n').map((room) => namedPlace(room, locale)).join('\n') ?? null
		}))
	});
	return { ko: catalog('ko'), en: catalog('en') };
}

// The separate 학년별 선택교과목 현황 workbook lists a description once
// across multiple sections. Use only explicit merged ranges, never fill down.
export function addElectivePlans(lectures: Lecture[], term: string, bytes: Buffer) {
	const book = XLSX.read(bytes, { type: 'buffer' });
	const descriptions = new Map<Lecture, string | null>();
	for (const name of book.SheetNames) {
		const sheet = book.Sheets[name];
		const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, range: 0 });
		const grade = Number(name[0]);
		const expected = term.slice(0, 4) + '학년도' + (term.endsWith('_1') ? '1' : '2') + '학기' + grade + '학년';
		if (!compact(grid[0]?.join('')).includes(expected)) throw new Error('Unexpected BNUE elective term: ' + name);
		const head = grid.findIndex((row) => row.some((value) => compact(value) === '교과목개요'));
		if (head < 0) continue;
		const titles = grid[head].map(compact);
		const title = titles.indexOf('과목'), body = titles.indexOf('교과목개요');
		for (const { s, e } of sheet['!merges'] ?? []) {
			if (s.r <= head || s.c !== e.c) continue;
			for (let r = s.r + 1; r <= e.r && r < grid.length; r++) grid[r][s.c] = grid[s.r][s.c];
		}
		for (const row of grid.slice(head + 1)) {
			const overview = String(row[body] ?? '').replace(/\uf09f/g, '•').replace(/\s+/g, ' ').trim();
			if (overview.length < 15 || /@|https?:|010-\d/.test(overview)) continue;
			const course = keyOf(String(row[title] ?? '').replace(/^\s*\d+\.\s*/, ''));
			const prof = compact(row[titles.indexOf('담당교수')]);
			const day = compact(row[titles.indexOf('요일')]);
			const date = day.length === 1 ? days.indexOf(day) : -1;
			const periods = compact(row[titles.indexOf('교시')]);
			if (!prof || !periods || date < 0) continue;
			const matches = lectures.filter((l) => l.group?.startsWith(grade + '-') && keyOf(l.title) === course &&
				l.prof?.includes(prof) && l.time.some((t) => t.date === date && t.sh === 8 + Number(periods[0]) &&
					t.eh === 8 + Number(periods.at(-1))));
			if (matches.length !== 1) continue;
			const [lecture] = matches;
			descriptions.set(lecture, descriptions.has(lecture) && descriptions.get(lecture) !== overview ? null : overview);
		}
	}
	for (const [lecture, overview] of descriptions) if (overview) lecture.plan = { scope: 'course', overview };
}

async function download(term: string, file: string, kind: 'timetable' | 'final' | 'elective' = 'timetable') {
	const number = kind === 'final' ? finalNotices[term] : kind === 'elective' ? electives[term] : announcements[term];
	const url = site + '/board/detail/community01_02/' + number;
	const html = await (await request('BNUE ' + term, url)).text();
	const buttons = html.matchAll(/<button\b[^>]*data-file-key="([\w-]+)"[^>]*data-role="fileDown"[^>]*>([\s\S]*?)<\/button>/gi);
	const pattern = kind === 'final' ? /기말(?:고사|시험)\s*시간표[^<]*\.xlsx/i :
		kind === 'elective' ? /학년별\s*선택교과목[^<]*\.xlsx/i : /학년별\s*시간표[^<]*\.xlsx/i;
	const match = [...buttons].find(([, , text]) => pattern.test(text));
	if (!match) throw new Error('Missing BNUE timetable: ' + url);
	const bytes = new Uint8Array(await (await request('BNUE workbook ' + term, site + '/file/download?fileKey=' + match[1])).arrayBuffer());
	if (bytes[0] !== 80 || bytes[1] !== 75) throw new Error('Expected an Excel workbook: ' + url);
	writeFileSync(file, bytes);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [terms = '', folder = 'node_modules/.cache/bnue'] = process.argv.slice(2);
	const keys = [...new Set(terms.split(','))].sort();
	for (const key of keys) if (!Object.hasOwn(announcements, key)) throw new Error('No BNUE notice for ' + key);
	mkdirSync(folder, { recursive: true });
	for (const key of keys) {
		const file = join(folder, key + '.xlsx');
		if (!existsSync(file)) await download(key, file);
		const exams = join(folder, key + '-final.xlsx');
		if (finalNotices[key] && !existsSync(exams)) await download(key, exams, 'final');
		const result = readWorkbook(readFileSync(file), key, Math.round(statSync(file).mtimeMs), finalNotices[key] ? readFileSync(exams) : undefined);
		const classes = join(folder, key + '-electives.xlsx');
		try {
			if (!existsSync(classes)) await download(key, classes, 'elective');
			const workbook = readFileSync(classes);
			for (const catalog of Object.values(result)) addElectivePlans(catalog.data, key, workbook);
		} catch (error) {
			console.warn('Skipping BNUE elective descriptions ' + key, error);
		}
		for (const locale of ['ko', 'en'] as const) {
			const dir = join('static/bnue', locale);
			mkdirSync(dir, { recursive: true });
			writeFileSync(join(dir, 'result_' + key + '.json'), JSON.stringify(result[locale]));
		}
		console.log(key + ': ' + result.ko.data.length + ' courses');
	}
	addTerms('bnue', keys);
}
