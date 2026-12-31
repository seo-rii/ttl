/**
 * Saves the catalogs of GIST from its public course search, without signing in: `node crawler/gist.ts 2026_3 [folder]`.
 * The answers are kept in the folder, and read from there if they are in it. A term in which few courses
 * have a time yet is still being put together and left out.
 */
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { devNull } from 'node:os';
import { promisify } from 'node:util';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Locale } from '../src/lib/core/preferences.ts';
import { parseTermKey } from '../src/lib/core/terms.ts';
import type { Catalog, Lecture, TimeSlot } from '../src/lib/core/types.ts';
import { englishPlace } from '../src/schools/gist/places.ts';
import { failure, reason, request, retry } from './retry.ts';
import { addTerms } from './semesters.ts';
import { addExams } from './gist-exams.ts';
import { downloadGistPlans } from './gist-plans.ts';
import { PlanReports } from './plan-reports.ts';

const SITE = 'https://zeus.gist.ac.kr';
const AGENT = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36';
const TERMS = ['', '10', '11', '20', '21'];
const LANGUAGES: Record<Locale, string> = { ko: 'kor', en: 'eng' };
const GRADUATE = 'USR01.GRSC';

/** A section as the course search answers, in either language. */
export interface Row {
	/** Code and section, "GS1001-01". */
	SNJT_DCLSS_NO: string;
	SBJT_NO: string;
	DCLSS_NO: string;
	SBJT_NM: string;
	/** Undergraduate or graduate. */
	UNIV_CLSF_CD: string;
	CPTN_DIV_NM: string;
	SUST_MJ_NM: string;
	/** One per line, with staff numbers: "홍길동[…]". */
	LT_SPRF_NM: string;
	/** Hours of lectures, hours of laboratory, and credits: "3/0/3". */
	PNT: string;
	ROOM_NM: string;
	TMTBL_NM: string;
	TLSN_CAPA: string;
	TLSN_CNT: string;
}

/** Without the number that every name of staff has after it. */
export const staffNames = (text: string) => text.replace(/\[\d*\]/g, '').split('\n').map((name) => name.trim()).filter(Boolean);

/** The rows of a table in an answer, whose records and fields are separated by control characters (Nexacro's SSV). */
export function readRows(answer: string, table: string): Row[] {
	const records = answer.split('\x1e');
	const start = records.indexOf(`Dataset:${table}`);
	if (start < 0) throw new Error(`No ${table} in the answer: ${answer.slice(0, 80)}`);
	const rest = records.slice(start + 1);
	const end = rest.findIndex((record) => !record || record.startsWith('Dataset:'));
	const [columns = [], ...rows] = rest.slice(0, end < 0 ? undefined : end)
		.filter((record) => /^(_RowType_|N)\x1f/.test(record)).map((record) => record.split('\x1f').slice(1));
	const names = columns.map((column) => column.split(':')[0]);
	return rows.map((row) => Object.fromEntries(row.map((value, i) => [names[i], value === '\x03' ? '' : value])) as unknown as Row);
}

const LIST = SITE + '/sys/lecture/lecture_open.do';
const SEARCH = SITE + '/uls/ulsOpenListQ/select.do';
const REFERER = SITE + '/QuickView.html?formname=Lecture::UlsOpenListQ.xfdl';

/** ZEUS sometimes sends a response header with leading whitespace, which Node's HTTP parser rejects.
 * In that case use curl for both requests in one process. No cookies are saved on disk. */
async function searchWithCurl(body: string) {
	const options = ['--silent', '--show-error', '--fail-early', '--fail', '--max-time', '60', '--cookie', '', '--user-agent', AGENT];
	const { stdout } = await promisify(execFile)('curl', [
		'-q', ...options, '--output', devNull, LIST, '--next', ...options,
		'--referer', REFERER, '--header', 'Content-Type: text/plain;charset=UTF-8', '--data-binary', body, SEARCH
	], { windowsHide: true, maxBuffer: 8 * 1024 * 1024 });
	return stdout;
}

async function download(term: string, locale: Locale): Promise<Row[]> {
	const { year, term: part } = parseTermKey(term);
	// The search only answers with the cookies of its page.
	const name = `GIST ${term} ${locale}`;
	const cookie = await retry(name, async () => {
		try {
			const page = await fetch(LIST, { headers: { 'user-agent': AGENT } });
			if (!page.ok) throw failure(page.status);
			await page.arrayBuffer();
			return page.headers.getSetCookie().map((entry) => entry.split(';')[0]).join('; ');
		} catch (error) {
			if (reason(error).includes('Unexpected whitespace after header value')) return null;
			throw error;
		}
	});
	const rows: Row[] = [];
	for (const level of ['USR01.UNIV', GRADUATE]) {
		await new Promise((resolve) => setTimeout(resolve, 1000));
		const query = {
			univ_clsf_cd: level, yy: year, shtm_cd: `USR03.${TERMS[part]}`, sust_mj_cd: '', cptn_div_cd: '', curs_rech_div_cd: '', cors_detl_div_cd: '',
			sbjt_nm: '', lang_div: LANGUAGES[locale], user_div: 'lec', cncllt_yn: 'N', lt_lang: ''
		};
		const body = ['SSV:utf-8', ...Object.entries(query).map(([name, value]) => `${name}=${value}`), ''].join('\x1e');
		const answer = cookie === null ? await searchWithCurl(body) : await (await request(name, SEARCH, {
			method: 'POST',
			headers: { 'user-agent': AGENT, cookie, referer: REFERER, 'content-type': 'text/plain;charset=UTF-8' },
			body
		})).text();
		rows.push(...readRows(answer, 'dsMain'));
	}
	return rows.map((row) => ({ ...row, LT_SPRF_NM: staffNames(row.LT_SPRF_NM).join('\n') }));
}

/**
 * The Korean list only says 필수, 선택 or 연구, and the English one more than that, in GIST's own words: these are its
 * types with their Korean names. Its English ones for 교양 and 기초 are the wrong way round, so they are not used.
 */
const TYPES: Record<string, readonly [ko: string, en: string]> = {
	'Mandatory General Science': ['교양필수', 'General Required'],
	'General Science Selection': ['교양선택', 'General Elective'],
	'Mandatory Liberal Arts': ['기초필수', 'Basic Required'],
	'Liberal Arts Electives': ['기초선택', 'Basic Elective'],
	'Required Concentration': ['전공필수', 'Major Required'],
	'Concentration Electives': ['전공선택', 'Major Elective'],
	Research: ['연구', 'Research'],
	'Free Electives': ['자유선택', 'Free Elective']
};
const GRADUATE_TYPE: Record<Locale, string> = { ko: '대학원 ', en: 'Graduate ' };

/** The type of research in the Korean list. */
const RESEARCH = '연구';

const DAYS = '월화수목금토일';

/** Reads "화 10:30~12:00\n목 10:30~12:00". "All 00:00~00:00" stands for no time. */
export function parseTimes(text: string): TimeSlot[] {
	return [...text.matchAll(/([월화수목금토일]) (\d\d):(\d\d)~(\d\d):(\d\d)/g)].map(([, day, ...clock]) => {
		const [sh, sm, eh, em] = clock.map(Number);
		return { date: DAYS.indexOf(day), sh, sm, eh, em };
	});
}

/**
 * Both catalogs of a term. `numbers` are those of the departments by their Korean name, which go on
 * with every new one, as timetables and links are saved with them.
 */
export function toCatalogs(rows: Record<Locale, Row[]>, numbers: Record<string, number>, version: number): Record<Locale, Catalog> {
	const english = new Map(rows.en.map((row) => [row.SNJT_DCLSS_NO, row]));
	for (const name of [...new Set(rows.ko.map((row) => row.SUST_MJ_NM))].sort()) {
		if (name) numbers[name] ??= Math.max(0, ...Object.values(numbers)) + 1;
	}
	const convert = (locale: Locale): Catalog => {
		const deptMap: Record<string, string> = {};
		const data = rows.ko.map((row): Lecture => {
			const other = english.get(row.SNJT_DCLSS_NO);
			// What is missing in English stays as it is.
			const say = (name: 'SBJT_NM' | 'SUST_MJ_NM' | 'LT_SPRF_NM') => ((locale === 'en' && other?.[name].trim()) || row[name].trim());
			const dept = numbers[row.SUST_MJ_NM];
			if (dept !== undefined) deptMap[dept] ??= say('SUST_MJ_NM');
			const type = TYPES[other?.CPTN_DIV_NM ?? '']?.[locale === 'ko' ? 0 : 1] ?? row.CPTN_DIV_NM;
			const prof = staffNames(say('LT_SPRF_NM'));
			const rooms = row.ROOM_NM.split('\n').map((room) => room.trim()).filter(Boolean);
			return {
				title: say('SBJT_NM').replace(/\s+/g, ' '),
				type: row.UNIV_CLSF_CD === GRADUATE ? GRADUATE_TYPE[locale] + type : type,
				code: row.SBJT_NO,
				group: row.DCLSS_NO,
				...(dept !== undefined && { dept }),
				...(prof.length && { prof }),
				where: rooms.map((room) => (locale === 'en' ? englishPlace(room) : room)).join('\n') || null,
				time: parseTimes(row.TMTBL_NM),
				credit: Number(row.PNT.split('/')[2]) || 0,
				cap: Number(row.TLSN_CAPA) || 0,
				reg: Number(row.TLSN_CNT) || 0
			};
		});
		return { data, version, deptMap };
	};
	return { ko: convert('ko'), en: convert('en') };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [terms = '', folder = 'node_modules/.cache/gist'] = process.argv.slice(2);
	mkdirSync(folder, { recursive: true });
	const fileOf = (term: string, locale: Locale) => join(folder, `courses_${term}_${locale}.json`);
	const load = async (term: string, locale: Locale): Promise<Row[]> => {
		const file = fileOf(term, locale);
		if (!existsSync(file)) writeFileSync(file, JSON.stringify(await download(term, locale), null, '\t'));
		return JSON.parse(readFileSync(file, 'utf8'));
	};
	const departments = 'src/schools/gist/departments.json';
	const numbers: Record<string, number> = existsSync(departments) ? JSON.parse(readFileSync(departments, 'utf8')) : {};
	const saved: string[] = [];
	for (const term of terms.split(',').filter(Boolean).sort()) {
		const fresh = !existsSync(fileOf(term, 'ko'));
		const ko = await load(term, 'ko');
		// Research never has a time, and is most of what there is in summer and winter.
		const taught = ko.filter((row) => row.CPTN_DIV_NM !== RESEARCH);
		const timed = taught.filter((row) => parseTimes(row.TMTBL_NM).length).length;
		if (timed < taught.length / 2 || !taught.length) {
			console.log(`${term}: not published, ${timed} of ${taught.length} courses have a time`);
			continue;
		}
		const catalogs = toCatalogs({ ko, en: await load(term, 'en') }, numbers, Math.round(statSync(fileOf(term, 'ko')).mtimeMs));
		await addExams(term, folder, catalogs);
		const reports = new PlanReports('gist', term, folder);
		if (reports.pending && (fresh || Number(process.env.TTL_PLAN_LIMIT) > 0)) {
			try {
				await downloadGistPlans(term, catalogs.ko, reports);
			} catch (error) {
				console.warn('GIST public report viewer unavailable:', reason(error));
			}
		}
		reports.apply(catalogs);
		for (const locale of ['ko', 'en'] as const) {
			mkdirSync(`static/gist/${locale}`, { recursive: true });
			writeFileSync(`static/gist/${locale}/result_${term}.json`, JSON.stringify(catalogs[locale]));
			console.log(`${term} ${locale}: ${catalogs[locale].data.length} courses`);
		}
		saved.push(term);
	}
	if (!saved.length) throw new Error('No courses');
	writeFileSync(departments, JSON.stringify(numbers, null, '\t') + '\n');
	addTerms('gist', saved);
}
