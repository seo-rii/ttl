/**
 * Collect explicit exam times from the public POSTECH and Konkuk syllabi.
 * Run after collecting a new course list. The small, reviewable output is also
 * read on subsequent imports so a timetable refresh never loses these exams.
 * node crawler/syllabus-exams.ts postech 2026_1,2026_3 [cache]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validDay, weekdayOf, type Exam } from '../src/lib/core/exams.ts';
import { validSlot } from '../src/lib/core/lectures.ts';
import { parseTermKey } from '../src/lib/core/terms.ts';
import type { Catalog, Lecture, TimeSlot } from '../src/lib/core/types.ts';
import { loadSchool } from '../src/schools/index.ts';
import { request } from './retry.ts';

type University = 'postech' | 'konkuk';
type RecordOfExam = Pick<Lecture, 'code' | 'group' | 'kcode' | 'examTimes'>;
type Results = Record<string, RecordOfExam[]>;
const source = (id: University) => 'crawler/' + id + '-syllabi.json';
const load = (id: University): Results => existsSync(source(id)) ? JSON.parse(readFileSync(source(id), 'utf8')) : {};
const key = (lecture: RecordOfExam) => JSON.stringify([lecture.code, lecture.group, lecture.kcode]);

/** Match identifiers, never the names or order of the two catalogs. A separate official exam table takes precedence. */
export function applySyllabi(id: University, term: string, catalogs: { ko: Catalog; en: Catalog }, rows = load(id)[term] ?? []) {
	const bySection = new Map(rows.map((row) => [key(row), row.examTimes]));
	for (const catalog of [catalogs.ko, catalogs.en]) {
		for (const lecture of catalog.data) {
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
	if (/tentative|tba|tbd|추후\s*결정|변경\s*가능|미정|예정|시간\s*내|time window|\d+\s*hours?|연습시험|모의시험|대체과제|과제물|발표|보고서|due date|presentation|project|report|paper|review/i.test(text)) return;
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

export function syllabusExams(id: University, term: string, lecture: Lecture, html: string) {
	const { year, term: part } = parseTermKey(term);
	if (!(part === 1 || part === 3)) return;
	const season = part === 1 ? '1학기' : '2학기';
	const lines = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>|<!--[\s\S]*?-->/gi, '')
		.replace(/<br\b[^>]*>|<\/(?:tr|p|div|li)>/gi, '\n').replace(/<[^>]*>|&nbsp;/g, ' ')
		.split(/[\n\r]+/).map((line) => line.trim().replace(/\s+/g, ' ')).filter(Boolean);
	const header = lines.join(' ');
	if (id === 'postech') {
		if (!header.includes(year + '년도 ' + season) || !header.includes('(' + lecture.code + '-' + lecture.group?.split('/')[0] + ')')) return;
	} else if (!header.includes(year + '년 ' + season + ' 강의계획서') || !header.includes('과목번호 ' + lecture.group + ' ')) return;
	const found = new Map<Exam, TimeSlot | null>();
	for (const [i, line] of lines.entries()) {
		const before = lines[i - 1];
		// Konkuk sometimes puts the exam name and its date in adjacent columns.
		const text = id === 'konkuk' && /^(중간|기말)고사$/.test(before) ? before + ' ' + line : line;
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

async function collect(id: University, terms: string[], folder: string, cachedOnly: boolean) {
	const school = await loadSchool(id);
	const results = load(id);
	mkdirSync(folder, { recursive: true });
	for (const term of terms) {
		const options = { ...parseTermKey(term), locale: 'ko' as const };
		if (options.term % 2 === 0) throw new Error('Only regular semesters have supported syllabus formats');
		const file = (locale: string) => 'static/' + id + '/' + locale + '/result_' + term + '.json';
		const read = (locale: string): Catalog => JSON.parse(readFileSync(file(locale), 'utf8'));
		const ko = read('ko'), en = read('en');
		const bySection = new Map((results[term] ?? []).map((row) => [key(row), row]));
		let count = 0;
		for (const lecture of ko.data) {
			const { code, group, kcode } = lecture;
			const number = id === 'postech' ? kcode : group;
			if (!number || !/^\d+$/.test(number)) continue;
			const path = join(folder, term + '-' + number + '.html');
			const url = school.syllabus?.(lecture, [], options);
			if (!url) continue;
			if (!existsSync(path)) {
				if (cachedOnly) continue;
				await new Promise((resolve) => setTimeout(resolve, 750));
				const res = await request(id, url, { headers: { 'accept-language': 'ko' } });
				const html = await res.text();
				if (!html.includes('강의계획서') && !html.includes('강의 계획서')) {
					console.warn('No public syllabus for ' + code + '-' + group);
					continue;
				}
				writeFileSync(path, html);
			}
			const examTimes = syllabusExams(id, term, lecture, readFileSync(path, 'utf8'));
			if (examTimes) bySection.set(key(lecture), { code, group, kcode, examTimes });
			else bySection.delete(key(lecture));
			count++;
		}
		if (!count) throw new Error('No syllabi for ' + term);
		// Replace only previously extracted values. Keep any independently published sittings.
		const old = new Map((results[term] ?? []).map((row) => [key(row), row.examTimes]));
		for (const catalog of [ko, en]) {
			for (const lecture of catalog.data) {
				const was = old.get(key(lecture));
				for (const kind of ['midterm', 'final'] as const) {
					if (was?.[kind] && JSON.stringify(was[kind]) === JSON.stringify(lecture.examTimes?.[kind])) delete lecture.examTimes![kind];
				}
				if (lecture.examTimes && !Object.keys(lecture.examTimes).length) delete lecture.examTimes;
			}
		}
		const rows = ko.data.flatMap((lecture) => bySection.get(key(lecture)) ?? []);
		results[term] = rows;
		applySyllabi(id, term, { ko, en }, rows);
		writeFileSync(source(id), JSON.stringify(results, null, '\t') + '\n');
		writeFileSync(file('ko'), JSON.stringify(ko));
		writeFileSync(file('en'), JSON.stringify(en));
		console.log(id, term, rows.length + ' sections with times from ' + count + ' syllabi');
	}
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [, , id, keys, ...options] = process.argv;
	const paths = options.filter((arg) => arg !== '--cached');
	if (!keys || !(id === 'konkuk' || id === 'postech') || paths.length > 1 || paths[0]?.startsWith('--')) {
		throw new Error('Usage: node crawler/syllabus-exams.ts <postech|konkuk> <terms> [cache] [--cached]');
	}
	await collect(id, keys.split(','), paths[0] || 'node_modules/.cache/' + id + '/syllabi', options.includes('--cached'));
}
