/**
 * node crawler/sejong.ts 2026_1,2026_3 [cache]
 * Each 수강편람 notice has a pair of spreadsheets. Add its article number here for a new
 * semester, or put both <term>_ko.xlsx and <term>_en.xlsx in the cache folder.
 * For each exam handbook add its attachment number below. The cache uses <term>.pdf.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { read, utils } from 'xlsx';
import { lectureKey, validSlot } from '../src/lib/core/lectures.ts';
import type { Locale } from '../src/lib/core/preferences.ts';
import { parseTermKey } from '../src/lib/core/terms.ts';
import type { Catalog, Lecture, TimeSlot } from '../src/lib/core/types.ts';
import { englishPlace } from '../src/schools/sejong/places.ts';
import { englishType, TYPES } from '../src/schools/sejong/short.ts';
import { request } from './retry.ts';
import { examTable, handbookText } from './sejong-exams.ts';
import { addTerms } from './semesters.ts';

const SITE = 'https://www.sejong.ac.kr/kor/intro/notice3.do';
const notices: Record<string, number> = { '2026_1': 862579, '2026_3': 891086 };
const handbooks: Record<string, number> = { '2026_1': 232292, '2026_3': 236782 };

async function exams(term: string, folder: string) {
	const attachment = handbooks[term];
	if (!attachment) return;
	const url = SITE + '?mode=download&articleNo=' + notices[term] + '&attachNo=' + attachment;
	const file = join(folder, term + '.pdf');
	const cached = existsSync(file);
	const pdf = cached ? readFileSync(file) : Buffer.from(await (await request('Sejong handbook ' + term, url)).arrayBuffer());
	const lookup = examTable(handbookText(pdf), term, url + '#page=23');
	if (!cached) writeFileSync(file, Uint8Array.from(pdf));
	return lookup;
}

export function attachments(html: string, term: string) {
	const result: Partial<Record<Locale, string>> = {};
	const { year, term: part } = parseTermKey(term);
	for (const [, href, label] of html.matchAll(/<a\s+href="(\?mode=download[^"]*)"[^>]*>([\s\S]*?)<\/a>/gi)) {
		const name = label.replace(/<[^>]*>/g, '').trim();
		if (!name.endsWith('.xlsx') || !name.startsWith(String(year))) continue;
		const url = new URL(href.replaceAll('&amp;', '&'), SITE).href;
		if (name.startsWith(year + (part === 1 ? '-1' : '-2')) && /강의시간표/.test(name)) result.ko = url;
		if (name.includes(part === 1 ? 'Spring Lecture Schedule' : 'Fall Lecture Schedule')) result.en = url;
	}
	if (!result.ko || !result.en) throw new Error('Missing Sejong timetable attachment for ' + term);
	return { ko: result.ko, en: result.en };
}

async function download(term: string, folder: string) {
	const files = { ko: join(folder, term + '_ko.xlsx'), en: join(folder, term + '_en.xlsx') };
	// Always fetch the pair together so that an incomplete cache cannot mix revisions.
	if (!existsSync(files.ko) || !existsSync(files.en)) {
		const article = notices[term];
		if (!article) throw new Error('No Sejong notice for ' + term + '. Add the article number or cache both spreadsheets.');
		const notice = await request('Sejong ' + term, SITE + '?articleNo=' + article + '&mode=view');
		const urls = attachments(await notice.text(), term);
		const fetchSheet = async (locale: Locale) => {
			const response = await request('Sejong ' + term + ' ' + locale, urls[locale]);
			const data = new Uint8Array(await response.arrayBuffer());
			if (data[0] !== 0x50 || data[1] !== 0x4b) throw new Error('Expected a Sejong workbook for ' + term + ' ' + locale);
			return data;
		};
		const ko = await fetchSheet('ko');
		const en = await fetchSheet('en');
		writeFileSync(files.ko, ko);
		writeFileSync(files.en, en);
	}
	return files;
}

/** Time ranges include the break. "월 수" is one slot on each day. */
export function parseTimes(text: string): TimeSlot[] {
	if (!text.trim()) return [];
	return text.trim().split(/\s*,\s*/).flatMap((part) => {
		const match = /^([월화수목금토일][월화수목금토일\s]*)(\d\d?):(\d\d)~(\d\d?):(\d\d)$/.exec(part);
		if (!match) throw new Error('Unknown Sejong meeting: ' + part);
		const [sh, sm, eh, em] = match.slice(2).map(Number);
		return [...match[1].replace(/\s/g, '')].map((day) => {
			const slot = { date: '월화수목금토일'.indexOf(day), sh, sm, eh, em };
			if (!validSlot(slot)) throw new Error('Invalid Sejong meeting: ' + part);
			return slot;
		});
	});
}

type Row = Record<string, string>;

/** 개설학과코드 appears only in the fall workbook. Read by header rather than position. */
export function rows(data: Buffer): Row[] {
	const book = read(data, { type: 'buffer', sheets: 0 });
	const table = utils.sheet_to_json<Row>(book.Sheets[book.SheetNames[0]], { defval: '', raw: false });
	return table.map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) =>
		[key.replace(/[\r\n]/g, '').trim(), String(value).trim()]
	)));
}

/** The English Department/Major column is blank, untranslated or cut short for some courses. */
const departments: Record<string, string> = {
	인문사회계열: 'Humanities and Social Sciences',
	자연생명계열: 'Natural and Life Sciences',
	경상호텔관광계열: 'Business, Economics, Hospitality and Tourism',
	공과계열: 'Engineering',
	첨단융합계열: 'Advanced Convergence',
	IT계열: 'Information Technology',
	AI연계융합전공: 'AI Interdisciplinary Studies',
	'AI연계융합전공 스마트투어리즘매니지먼트소프트웨어': 'Smart Tourism Management Software',
	'AI연계융합전공 시스템생명공학': 'Systems Biotechnology',
	'AI연계융합전공 자율비행체ICT': 'Autonomous Aircraft ICT',
	AI융합전자공학과: 'AI Convergence Electronic Engineering',
	국방AI로봇융합공학과: 'Defense AI and Robotics Engineering',
	국방AI융합시스템공학과: 'Defense AI Convergence Systems Engineering',
	'글로벌인재학부 국제통상전공': 'Global Leadership, International Trade',
	'글로벌인재학부 한국언어문화전공': 'Global Leadership, Korean Language and Culture',
	'법학부 법학전공': 'Law',
	사이버국방학과: 'Cyber Defense',
	양자지능정보학과: 'Quantum Intelligence and Information',
	우주항공시스템공학부: 'Aerospace Systems Engineering',
	'우주항공시스템공학부 지능형드론융합전공': 'Intelligent Drone Convergence',
	'우주항공시스템공학부 항공시스템공학전공': 'Aviation Systems Engineering',
	지능IoT학과: 'Intelligent Internet of Things',
	지능정보융합학과: 'Intelligence and Information Convergence',
	콘텐츠소프트웨어학과: 'Content Software',
	환경융합공학과: 'Environmental Convergence Engineering'
};

/** 순번 and No. match across sheets. The same course number and class can be offered by
 * multiple departments, each with its own time, room and lecturer. */
export function toCatalogs(ko: Row[], en: Row[], numbers: Record<string, number>, version: number, lookup?: ReturnType<typeof examTable>): Record<Locale, Catalog> {
	const english = new Map(en.map((row) => [row['No.'], row]));
	if (!ko.length || ko.length !== en.length || english.size !== ko.length) throw new Error('Missing or repeated Sejong rows');
	const result: Record<Locale, Catalog> = { ko: { data: [], deptMap: {}, version }, en: { data: [], deptMap: {}, version } };
	const keys = new Set<ReturnType<typeof lectureKey>>();
	for (const row of ko) {
		const other = english.get(row.순번);
		const { 개설학과전공: name, 학수번호: code, 분반: group, 교과목명: title, 이수구분: type } = row;
		const credit = Number(row.학점);
		if (!row.순번 || !name || !code || !group || !title || !row.학점 || !Number.isFinite(credit) || credit < 0 || !TYPES.ko.includes(type)
			|| !other || other['Course No.'] !== code || other.Class !== group || !other['Course Title']
			|| !Object.hasOwn(row, '강의실') || !Object.hasOwn(row, '메인교수명') || !Object.hasOwn(row, '요일 및 강의시간')) {
			throw new Error('Inconsistent Sejong course row ' + row.순번 + ' (' + code + '-' + group + ')');
		}
		english.delete(row.순번);
		const dept = numbers[name] ??= Math.max(0, ...Object.values(numbers)) + 1;
		const key = lectureKey({ code, group, dept });
		if (keys.has(key)) throw new Error('Duplicate Sejong section ' + key);
		keys.add(key);
		result.ko.deptMap[dept] = name;
		result.en.deptMap[dept] = departments[name] || other['Department/Major'] || name;
		const time = parseTimes(row['요일 및 강의시간']);
		const schedule = lookup?.(row);
		const rooms = [...new Set(row.강의실.split(/\s*,\s*/).filter(Boolean))];
		for (const locale of ['ko', 'en'] as const) {
			const isEnglish = locale === 'en';
			const prof = (isEnglish && other.Lecturer) || row.메인교수명;
			const course: Lecture = {
				code, group, dept,
				title: isEnglish ? other['Course Title'] : title,
				type: isEnglish ? englishType(type) : type,
				...(prof && { prof: [prof] }),
				where: (isEnglish ? rooms.map(englishPlace) : rooms).join('\n') || null,
				time, credit, ...schedule
			};
			result[locale].data.push(course);
		}
	}
	return result;
}

/** Sejong's public booklet describes a course independently of its lecturer.
 * Only match a unique course number, name AND credit value in the same edition. */
export function applyOutlines(term: string, catalogs: Record<Locale, Catalog>) {
	if (term !== '2026_1' && term !== '2026_3') return;
	const outlines: Record<string, [string, string]> = JSON.parse(readFileSync('crawler/sejong-outlines.json', 'utf8'));
	for (const [i, row] of catalogs.ko.data.entries()) {
		const pair = outlines[row.title.replace(/\s+/g, '') + ':' + row.credit];
		const other = catalogs.en.data[i];
		if (!pair || pair[0] !== row.code || row.code !== other?.code || row.group !== other.group || row.dept !== other.dept) continue;
		row.plan = other.plan = { scope: 'course', overview: pair[1] };
	}
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [terms = '', folder = 'node_modules/.cache/sejong'] = process.argv.slice(2);
	mkdirSync(folder, { recursive: true });
	const file = 'src/schools/sejong/departments.json';
	const numbers: Record<string, number> = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
	const saved: string[] = [];
	for (const term of terms.split(',').filter(Boolean).sort()) {
		parseTermKey(term);
		const files = await download(term, folder);
		const version = Math.round(statSync(files.ko).mtimeMs);
		const lookup = await exams(term, folder);
		const catalogs = toCatalogs(rows(readFileSync(files.ko)), rows(readFileSync(files.en)), numbers, version, lookup);
		applyOutlines(term, catalogs);
		for (const locale of ['ko', 'en'] as const) {
			const dir = join('static/sejong', locale);
			mkdirSync(dir, { recursive: true });
			writeFileSync(join(dir, 'result_' + term + '.json'), JSON.stringify(catalogs[locale]));
		}
		console.log(term + ': ' + catalogs.ko.data.length + ' courses');
		saved.push(term);
	}
	if (!saved.length) throw new Error('No courses');
	writeFileSync(file, JSON.stringify(numbers, null, '\t') + '\n');
	addTerms('sejong', saved);
}
