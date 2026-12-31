/**
 * Read public plans and extract unambiguous exam times. A regular timetable
 * refresh can reuse the published plan for the same section and lecturer.
 * node crawler/syllabus-exams.ts postech 2026_1,2026_3 [cache]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validDay, weekdayOf, type Exam } from '../src/lib/core/exams.ts';
import { validSlot } from '../src/lib/core/lectures.ts';
import { parseTermKey } from '../src/lib/core/terms.ts';
import type { Catalog, CoursePlan, Lecture, TimeSlot } from '../src/lib/core/types.ts';
import { loadSchool } from '../src/schools/index.ts';
import { request } from './retry.ts';
import { htmlPlan } from './plan-text.ts';
import { inhaPlan, inhaReport } from './inha-plans.ts';
import { koreaPlan, koreaReport } from './korea-plans.ts';

type University = 'postech' | 'konkuk' | 'korea' | 'inha';
type RecordOfExam = Pick<Lecture, 'code' | 'group' | 'kcode' | 'examTimes'>;
type Results = Record<string, RecordOfExam[]>;
const source = (id: University) => 'crawler/' + id + '-syllabi.json';
const load = (id: University): Results => existsSync(source(id)) ? JSON.parse(readFileSync(source(id), 'utf8')) : {};
const key = (lecture: RecordOfExam) => JSON.stringify([lecture.code, lecture.group, lecture.kcode]);
const file = (id: University, term: string, locale: string) => 'static/' + id + '/' + locale + '/result_' + term + '.json';

/** Match identifiers, never the names or order of the two catalogs. A separate official exam table takes precedence. */
export function applySyllabi(id: University, term: string, catalogs: { ko: Catalog; en: Catalog }, rows = load(id)[term] ?? []) {
	const previous = file(id, term, 'ko');
	const plans = new Map<string, CoursePlan>();
	if (existsSync(previous)) {
		const old: Catalog = JSON.parse(readFileSync(previous, 'utf8'));
		const byKey = new Map(old.data.map((l) => [key(l), l]));
		for (const lecture of catalogs.ko.data) {
			const was = byKey.get(key(lecture));
			if (was?.plan && was.title === lecture.title && JSON.stringify(was.prof) === JSON.stringify(lecture.prof)) {
				plans.set(key(lecture), was.plan);
			}
		}
	}
	const bySection = new Map(rows.map((row) => [key(row), row.examTimes]));
	for (const catalog of [catalogs.ko, catalogs.en]) {
		for (const lecture of catalog.data) {
			const plan = plans.get(key(lecture));
			if (plan) lecture.plan = plan;
			const times = bySection.get(key(lecture));
			if (times) lecture.examTimes = { ...times, ...lecture.examTimes };
		}
	}
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const pad = (n: number) => String(n).padStart(2, '0');
const dates = /(?<!\d)(?:(\d{1,2})\s*(?:월\s*|[/.])(\d{1,2})\s*일?|\b(Mar|Apr|May|Jun|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?)(?!\d)/gi;
const clock = /(?<!\d)(\d{1,2}):(\d\d)\s*(am|pm)?\s*(?:[-–—~]+|to)\s*(\d{1,2}):(\d\d)\s*(am|pm)?/i;
const korean = /(오전|오후|저녁)?\s*(\d{1,2})시\s*(?:(\d{1,2})분|(반))?\s*(?:부터|[-~–])\s*(오전|오후|저녁)?\s*(\d{1,2})시\s*(?:(\d{1,2})분|(반))?/;

function hour(value: string, suffix?: string) {
	const h = Number(value);
	if (h > 12) return h;
	if (/^(오후|저녁|pm)$/i.test(suffix ?? '')) return h % 12 + 12;
	return /^(오전|am)$/i.test(suffix ?? '') ? h % 12 : h;
}

/** Require one unambiguous local date and both endpoints on the same line.
 * Ranges of dates, grading weights, tentative weeks and start times alone are not appointments. */
function sitting(text: string, year: number, term: number): TimeSlot | undefined {
	if (/tentative|tba|tbd|추후\s*결정|변경\s*가능|미정|예정|시간\s*내|time window|\d+\s*hours?|연습시험|모의시험|대체과제|과제물|발표|보고서|due date|presentation|project|report|paper|\breview/i.test(text)) return;
	if ([...text.matchAll(/(?<!\d)(20\d\d)(?!\d)/g)].some((match) => Number(match[1]) !== year)) return;
	if (/\d{1,2}[./월]\s*\d{1,2}일?\s*[-~–]\s*\d/.test(text)) return;
	const days = [...text.matchAll(dates)];
	if (days.length !== 1) return;
	const [, m, d, name, day] = days[0];
	const month = m ? +m : MONTHS.indexOf(name.toLowerCase()) + 1;
	if (!(term === 1 ? month >= 3 && month <= 6 : month >= 9 && month <= 12)) return;
	const on = [year, pad(month), pad(Number(d || day))].join('-');
	if (!validDay(on)) return;
	const date = weekdayOf(on);
	const dow = /\b(mon|tue|wed|thu|fri|sat|sun)(?:day|sday|nesday|rsday|urday)?\b/i.exec(text);
	if (dow && ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].indexOf(dow[1].toLowerCase()) !== date) return;
	const weekday = /(?:\(|\d\s*일?\s*)([월화수목금토일])(?:요일|\)|\s*,)/.exec(text);
	if (weekday && '월화수목금토일'.indexOf(weekday[1]) !== date) return;
	const time = clock.exec(text);
	const ko = korean.exec(text);
	if (!time && !ko) return;
	if (time && (ko || clock.test(text.slice(time.index + time[0].length)))) return;
	if (ko && korean.test(text.slice(ko.index + ko[0].length))) return;
	const [sh, sm, eh, em] = time
		? [hour(time[1], time[3] ?? time[6]), +time[2], hour(time[4], time[6] ?? time[3]), +time[5]]
		: [hour(ko![2], ko![1]), ko![4] ? 30 : Number(ko![3] || 0), hour(ko![6], ko![5] ?? ko![1]), ko![8] ? 30 : Number(ko![7] || 0)];
	const slot = { on, date, sh, sm, eh, em };
	if (sh < 6 || !validSlot(slot)) return;
	const room = /(?:@|\bon\s+)([A-Za-z]+\s*#?\s*\d{2,4})\b|\b(Math\s*#?\s*\d{3})\b|(대강당)\s*$/i.exec(text);
	return room ? { ...slot, room: room[1] || room[2] || room[3] } : slot;
}

function verifiedLines(id: 'konkuk' | 'postech', term: string, lecture: Lecture, html: string) {
	const { year, term: part } = parseTermKey(term);
	const season = ['', '1학기', id === 'postech' ? '여름학기' : '하계 계절학기', '2학기', id === 'postech' ? '겨울학기' : '동계 계절학기'][part];
	const lines = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>|<!--[\s\S]*?-->/gi, '')
		.replace(/<br\b[^>]*>|<\/(?:tr|p|div|li)>/gi, '\n').replace(/<[^>]*>|&nbsp;/g, ' ')
		.split(/[\n\r]+/).map((line) => line.trim().replace(/\s+/g, ' ')).filter(Boolean);
	const header = lines.join(' ');
	if (id === 'postech') {
		if (!header.includes(year + '년도 ' + season) || !header.includes('(' + lecture.code + '-' + lecture.group?.split('/')[0] + ')')) return;
	} else if (!header.includes(year + '년 ' + season + ' 강의계획서') || !header.includes('과목번호 ' + lecture.group + ' ')) return;
	return lines;
}

export function syllabusExams(id: 'konkuk' | 'postech', term: string, lecture: Lecture, html: string) {
	const lines = verifiedLines(id, term, lecture, html);
	return lines && extractExams(term, lines, id === 'konkuk');
}

export function extractExams(term: string, lines: string[], adjacent = false) {
	const { year, term: part } = parseTermKey(term);
	if (part !== 1 && part !== 3) return;
	const found = new Map<Exam, TimeSlot | null>();
	for (const [i, line] of lines.entries()) {
		const before = lines[i - 1];
		// Konkuk sometimes puts the exam name and its date in adjacent columns.
		const text = adjacent && /^(중간|기말)고사$/.test(before) ? before + ' ' + line : line;
		const mid = /중간(?:시험|고사)|\bmid[- ]?term\b/i.test(text);
		const final = /기말(?:시험|고사)|\bfinal\b/i.test(text);
		if (mid === final) continue;
		const kind = mid ? 'midterm' : 'final';
		const slot = sitting(text, year, part);
		if (!slot) continue;
		const old = found.get(kind);
		found.set(kind, old === undefined || JSON.stringify(old) === JSON.stringify(slot) ? slot : null);
	}
	const times: NonNullable<Lecture['examTimes']> = {};
	for (const [kind, slot] of found) if (slot) times[kind] = [slot];
	if (Object.keys(times).length) return times;
}

/** A new course list gets a bounded first pass. Replaying a cached list stays
 * offline unless the operator requests another batch. */
export function planLimit(cached: boolean) {
	return Number(process.env.TTL_PLAN_LIMIT ?? (cached ? 0 : 50));
}

/** Download one public document at a time per university. */
export async function fillSyllabi(
	id: University, term: string, catalogs: { ko: Catalog; en: Catalog }, folder: string, limit: number
) {
	if (limit !== Infinity && (!Number.isSafeInteger(limit) || limit < 0)) throw new Error('Invalid TTL_PLAN_LIMIT');
	const results = load(id);
	const old = results[term] ?? [];
	applySyllabi(id, term, catalogs, old);
	const bySection = new Map(old.map((row) => [key(row), row]));
	const school = await loadSchool(id);
	const options = { ...parseTermKey(term), locale: 'ko' as const };
	const en = new Map(catalogs.en.data.map((row) => [key(row), row]));
	let requests = 0, count = 0;
	mkdirSync(folder, { recursive: true });
	for (const lecture of catalogs.ko.data) {
		const { code, group, kcode } = lecture;
		const other = en.get(key(lecture));
		if (!other || !code || !group) continue;
		const number = id === 'postech' ? kcode : id === 'konkuk' ? group : [code, group, kcode].filter(Boolean).join('-');
		if (!number || !/^[\w.-]+$/.test(number)) continue;
		const ext = id === 'korea' ? 'json' : id === 'inha' && !lecture.syllabus?.includes('abeek.') ? 'xml' : 'html';
		const path = join(folder, term + '-' + number + '.' + ext);
		let text: string | undefined;
		if (existsSync(path)) {
			text = readFileSync(path, 'utf8');
		} else {
			if (requests >= limit || (lecture.plan && limit !== Infinity)) continue;
			const url = lecture.syllabus ?? school.syllabus?.(lecture, [], options);
			if (!url) continue;
			requests++;
			await new Promise((resolve) => setTimeout(resolve, 750));
			if (id === 'korea') text = await koreaReport(lecture, term);
			else if (id === 'inha') text = await inhaReport(lecture);
			else text = await (await request(id, url, { headers: { 'accept-language': 'ko' } })).text();
			// Remember a missing report as well, so the next bounded batch can
			// reach later sections. A fresh cache checks publication again.
			writeFileSync(path, text ?? '');
		}
		if (!text) continue;

		let plan: CoursePlan | undefined;
		let lines: string[] | undefined;
		if (id === 'korea') plan = koreaPlan(JSON.parse(text), lecture, term);
		else if (id === 'inha') plan = inhaPlan(text, lecture, term);
		else {
			lines = verifiedLines(id, term, lecture, text);
			if (!lines) continue;
			plan = htmlPlan(id, text);
		}
		if (!plan && !lines) continue;
		if (plan) {
			lecture.plan = other.plan = plan;
			count++;
		}
		if (plan?.scope === 'course') continue;
		const examLines = lines ?? [plan?.grading, ...(plan?.weeks ?? [])].flatMap((s) => s?.split('\n') ?? []);
		const times = extractExams(term, examLines, id === 'konkuk');
		const previous = bySection.get(key(lecture))?.examTimes;
		for (const row of [lecture, other]) {
			for (const kind of ['midterm', 'final'] as const) {
				// Replace only times that were imported from this document.
				if (previous?.[kind] && JSON.stringify(previous[kind]) === JSON.stringify(row.examTimes?.[kind])) delete row.examTimes![kind];
			}
			if (row.examTimes && !Object.keys(row.examTimes).length) delete row.examTimes;
			if (times) row.examTimes = { ...times, ...row.examTimes };
		}
		if (times) bySection.set(key(lecture), { code, group, kcode, examTimes: times });
		else bySection.delete(key(lecture));
	}
	const rows = catalogs.ko.data.flatMap((lecture) => bySection.get(key(lecture)) ?? []);
	if (JSON.stringify(rows) !== JSON.stringify(old)) {
		results[term] = rows;
		writeFileSync(source(id), JSON.stringify(results, null, '\t') + '\n');
	}
	console.log(id, term, count + ' plans read, ' + rows.length + ' sections with exam times');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [, , id, keys, ...options] = process.argv;
	const paths = options.filter((arg) => arg !== '--cached');
	if (!keys || !(id === 'konkuk' || id === 'postech' || id === 'korea' || id === 'inha') || paths.length > 1 || paths[0]?.startsWith('--')) {
		throw new Error('Usage: node crawler/syllabus-exams.ts <postech|konkuk|korea|inha> <terms> [cache] [--cached]');
	}
	const folder = paths[0] || 'node_modules/.cache/' + id + '/syllabi';
	const limit = options.includes('--cached') ? 0 : Number(process.env.TTL_PLAN_LIMIT ?? Infinity);
	for (const term of keys.split(',')) {
		parseTermKey(term);
		const read = (locale: string): Catalog => JSON.parse(readFileSync(file(id, term, locale), 'utf8'));
		const catalogs = { ko: read('ko'), en: read('en') };
		await fillSyllabi(id, term, catalogs, folder, limit);
		for (const locale of ['ko', 'en'] as const) writeFileSync(file(id, term, locale), JSON.stringify(catalogs[locale]));
	}
}
