/**
 * Saves the catalogs of Dongguk University's Seoul campus from its public course list, without signing in:
 * `node crawler/dongguk.ts 2026_3,2026_4 [folder]`. The answers are kept in the folder, and read from there if they are in it.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Locale } from '../src/lib/core/preferences.ts';
import type { Catalog, CoursePlan, Lecture, TimeSlot } from '../src/lib/core/types.ts';
import { cleanField, keepReports, planFields } from './plan-reports.ts';
import { namedPlace } from '../src/schools/dongguk/places.ts';
import { request } from './retry.ts';
import { addTerms } from './semesters.ts';

const SITE = 'https://support.dongguk.edu/';
/** 시간표 및 강의계획서 in the site map of www.dongguk.edu, which opens the list for visitors. */
const PAGE = `${SITE}unis/index.do?t=6544684B636D786A4E6B4A46566E63355A45394D536D78524E44526F647A3039`;
const SEMESTERS: Record<string, string> = { 1: 'CM160.10', 2: 'CM160.11', 3: 'CM160.20', 4: 'CM160.21' };

/** Keep the published descriptions and evaluation percentages, without staff numbers or remarks. */
const FIELDS = [
	'SBJ_NO', 'DVCLS', 'SBJ_NM', 'SBJ_ENG_NM', 'CDT', 'CPDIV_CD', 'CPDIV_CD_NM', 'DETL_CURI_CD_NM', 'COLG_NM', 'DPT_NM', 'MJR_NM',
	'OPEN_DPTMJR_CD', 'DEPT_ENG_ABR_NM', 'PROF_KOR_DSC', 'TMTBL_KOR_DSC', 'ROOM_KOR_DSC', 'TKCRS_PCNT', 'ALL_FULL_PCNT'
] as const;
export type Row = Record<(typeof FIELDS)[number], string | number | null> & { plans?: Record<Locale, CoursePlan> };

/** The two descriptions belong to the course, while marking percentages are section-specific. */
export function sectionPlans(row: Record<string, unknown>) {
	const labels: Record<string, [string, string]> = {
		ATND_EVAL: ['출석', 'Attendance'], MID_EVAL: ['중간', 'Midterm'], FNL_EVAL: ['기말', 'Final'], PROJ_EVAL: ['과제', 'Assignments']
	};
	for (let i = 1; i <= 5; i++) {
		const label = cleanField(String(row['ETC_EVAL' + i + '_DSC'] ?? ''));
		labels['ETC_EVAL' + i] = [label || '기타 ' + i, label && !/^기타\d?$/.test(label) ? label : 'Other ' + i];
	}
	const parts = Object.entries(labels).flatMap(([k, names]) => {
		const rate = Number(row[k + '_RATE']);
		return rate > 0 && rate <= 100 ? [{ names, rate }] : [];
	});
	const valid = parts.reduce((sum, part) => sum + part.rate, 0) === 100;
	const ko = cleanField(String(row.SBJ_KOR_EXPLN_DSC ?? ''));
	const en = cleanField(String(row.SBJ_ENG_EXPLN_DSC ?? ''));
	const make = (i: number, overview: string) => {
		const grading = valid ? parts.map(({ names, rate }) => names[i] + ' ' + rate + '%').join(', ') : '';
		const plan = planFields({ overview, grading });
		if (plan && !grading) plan.scope = 'course';
		return plan;
	};
	const first = make(0, ko || en), second = make(1, en || ko);
	return first && second ? { ko: first, en: second } : undefined;
}

/** The sections of a term, or null if the list says that it does not show it (yet). */
export function parseRows(answer: string): Row[] | null {
	const { dsMain, ERRMSGINFO } = JSON.parse(answer) as { dsMain?: Row[]; ERRMSGINFO?: { ERRMSG: string } };
	if (ERRMSGINFO && /조회기간 아닙니다/.test(ERRMSGINFO.ERRMSG)) return null;
	if (!dsMain?.length) throw new Error(ERRMSGINFO?.ERRMSG ?? 'No courses');
	return dsMain.map((row) => {
		const plans = sectionPlans(row);
		const section = Object.fromEntries(FIELDS.map((field) => [field, row[field] ?? null])) as unknown as Row;
		if (plans) section.plans = plans;
		return section;
	});
}

/** Asks for what the page asks for when a visitor opens it and presses 조회. */
async function visit(): Promise<(term: string) => Promise<string>> {
	const cookies = new Map<string, string>();
	const ask = async (path: string, form?: [name: string, value: string][]) => {
		await new Promise((resolve) => setTimeout(resolve, 1000));
		const response = await request(path, new URL(path, SITE), {
			headers: { 'user-agent': 'course-catalog-script', referer: PAGE, 'x-requested-with': 'XMLHttpRequest', cookie: [...cookies].map((pair) => pair.join('=')).join('; ') },
			...(form && { method: 'POST', body: new URLSearchParams(form) })
		});
		for (const entry of response.headers.getSetCookie()) {
			const [, name, value] = /^([^=]+)=([^;]*)/.exec(entry) ?? [];
			if (name) cookies.set(name, value);
		}
		return response.text();
	};
	/** A form has parts with names of their own, `@d1#SBJ_NO`. */
	const part = (key: string, name: string, values: Record<string, string>): [string, string][] => [
		...Object.entries(values).map(([field, value]): [string, string] => [`@${key}#${field}`, value]),
		['@d#', `@${key}#`], [`@${key}#`, name], [`@${key}#tp`, 'dm']
	];
	const session = { _psnIncldPgmResn: '', _psnIncldPgmResnCd: '', _vsRdsnPerm: '', _runningNana: '', _runningMainOpenKey: '', _runningLoginIdenNo: '' };
	const main = { MAIN_PAGE: 'main/singlemain' };

	await ask(PAGE);
	await ask('main/login/ed/LoginEd40/doLogin.do', Object.entries(session));
	await ask('unis/main/view/main/doInit.do', [...Object.entries(session), ...part('d1', 'dmMainInfo', main)]);
	const { dsUserMenuListLeft: [menu] = [], dmUserInfo: visitor } = JSON.parse(await ask('unis/main/view/menu/doListUserMenuListTop.do', [
		...Object.entries(session), ...part('d1', 'dmSearch', { AGRE_EXEC_CD: '', PSN_IDEN_NO: '' }), ...part('d2', 'dmMainInfo', main)
	]));
	if (!/^종합강의시간표/.test(menu?.MENU_NM)) throw new Error('The course list is not open to visitors');
	Object.assign(session, { _runningNana: menu.NANA, _runningMainOpenKey: visitor.MAIN_OPEN_KEY, _runningLoginIdenNo: visitor.LOGIN_IDEN_NO });

	return (term) => {
		const [year, number] = term.split('_');
		return ask('ed/edc/lesn/EdcLesn010/doList.do', [...Object.entries(session), ...part('d1', 'dmSearch', {
			// 학부(서울)
			OPEN_ORGN_CLSF_CD: 'CM015.110', ORGN_LCLSF_CD: 'CM025.110', OPEN_YY: year, OPEN_SEM_CD: SEMESTERS[number],
			SBJ_NO: '', COLG_CD: '', DPT_CD: '', MJR_CD: '', CURI_CD: '', DETL_CURI_CD: '', EMP_NO: '', CAMP_FG: '', LESN_REGN_CD: '', LESN_STY_CD: '', DAY_CD: '', LOCALE: ''
		})]);
	};
}

const DAYS = '월화수목금토일';
const text = (value: string | number | null) => String(value ?? '').replace(/\s+/g, ' ').trim();

/** "월, 수 4교시(12:00) ~ 5교시(13:30), 금 2.5교시(10:30) ~ 4교시(12:30)". The list gives the hours of its periods, which differ in the evening. */
export function parseTimes(times: string): TimeSlot[] {
	const slots: [date: number, start: number, end: number][] = [];
	for (const [, days, h1, m1, h2, m2] of times.matchAll(/((?:[월화수목금토일](?:, )?)+) [\d.]+교시\((\d+):(\d+)\) ~ [\d.]+교시\((\d+):(\d+)\)/g)) {
		const start = Number(h1) * 60 + Number(m1), end = Number(h2) * 60 + Number(m2);
		for (const day of days.split(', ')) if (start < end) slots.push([DAYS.indexOf(day), start, end]);
	}
	const joined: typeof slots = [];
	for (const [date, start, end] of slots.sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
		const last = joined.at(-1);
		if (last?.[0] === date && start <= last[2]) last[2] = Math.max(last[2], end);
		else joined.push([date, start, end]);
	}
	return joined.map(([date, start, end]) => ({ date, sh: Math.floor(start / 60), sm: start % 60, eh: Math.floor(end / 60), em: end % 60 }));
}

/** The rooms, one per line. Their names have commas and brackets as well: "E347(원흥관 1,3 405-347 강의실), B262(법학/만해관 303-208 무진선원(좌선실))". */
export function parseRooms(rooms: string, locale: Locale): string | null {
	const parts = rooms.split(/, (?=[^()]*\(\S+(?: 1,3)? (?:\d{3,4}-|[A-Z]\d))/).map((part) => part.trim()).filter(Boolean);
	return [...new Set(parts.map((part) => namedPlace(part, locale)))].join('\n') || null;
}

/** The list writes some types short in one column and long in another. */
const TYPES: Record<string, readonly [ko: string, en: string]> = {
	전공: ['전공', 'Major'],
	전필: ['전공필수', 'Major Required'],
	전선: ['전공선택', 'Major Elective'],
	대기: ['대학전공기초', 'College Major Basics'],
	학기: ['학문기초', 'Academic Basics'],
	공교: ['공통교양', 'Common Liberal Arts'],
	일교: ['일반교양', 'General Liberal Arts'],
	직필: ['교직필수', 'Education Required'],
	직선: ['교직선택', 'Education Elective'],
	군사: ['군사학', 'Military Science'],
	나노: ['나노디그리', 'Nano Degree'],
	평필: ['평생교육필수', 'Lifelong Education Required']
};

/** The areas of a type, as the list has them in English. The last three have no English there. */
const AREAS: Record<string, string> = {
	전문: 'Professional', 기초: 'Basic', 기초공통: 'Basic Common', 이론: 'Theory',
	'제4영역:자연과학': 'Area 4: Natural Sciences', '제5영역:외국어': 'Area 5: Foreign Languages',
	인문: 'Humanities', 사회: 'Social Studies', 자연: 'Nature', 문화예술체육: 'Culture, Arts and Sports', 자기계발: 'Self-development', 융복합: 'Convergence', AI융합: 'AI Convergence',
	동국인성: 'Dongguk Personality', 사고와소통: 'Thinking and Communication', '창의·융합': 'Creativity and Convergence', AI리터러시: 'AI Literacy', SW: 'SW',
	학문목적한국어: 'Korean for Academic Purpose', 기초역량: 'Basic Competency', 한국문화: 'Korean Culture', 문화: 'Culture',
	AI와인간: 'AI and Humans', 문화콘텐츠: 'Cultural Content', 지구촌문제: 'Global Issues'
};

/** "공통교양(동국인성)" and "Common Liberal Arts (Dongguk Personality)". */
function typeOf(row: Row, locale: Locale): string {
	const [ko, en] = TYPES[text(row.CPDIV_CD)] ?? [text(row.CPDIV_CD_NM), text(row.CPDIV_CD_NM)], area = text(row.DETL_CURI_CD_NM);
	if (locale === 'ko') return area ? `${ko}(${area})` : ko;
	return area ? `${en} (${AREAS[area] ?? area})` : en;
}

/** The colleges, as the university's English site has them. */
const COLLEGES: Record<string, string> = {
	불교대학: 'College of Buddhist Studies',
	문과대학: 'College of Humanities',
	이과대학: 'College of Natural Science',
	법과대학: 'College of Law',
	사회과학대학: 'College of the Social Science',
	경찰사법대학: 'College of Police and Criminal Justice',
	경영대학: 'Dongguk Business School',
	공과대학: 'College of Engineering',
	첨단융합대학: 'College of Advanced Convergence Engineering',
	사범대학: 'College of Education',
	예술대학: 'College of Arts',
	미래융합대학: 'College of Future Convergence',
	다르마칼리지: 'Dharma College'
};

/** "수학과", "건축공학부 / 건축학전공", and "공과대학" for what the list has as "공과대" or without a department. */
export function departmentName(row: Pick<Row, 'COLG_NM' | 'DPT_NM' | 'MJR_NM'>): string {
	const [college, department, major] = [row.COLG_NM, row.DPT_NM, row.MJR_NM].map((name) => text(name).replaceAll('.', '·'));
	if (!department || COLLEGES[department.replace(/(?:학)?(?:\(.*\))?$/, '학')] === COLLEGES[college] && COLLEGES[college]) return college;
	return major ? `${department} / ${major}` : department;
}

/**
 * Both catalogs of a term. `numbers` are those of the departments by their Korean name, which go on
 * with every new one, as timetables and links are saved with them.
 */
export function toCatalogs(rows: Row[], numbers: Record<string, number>, version: number): Record<Locale, Catalog> {
	const id = (row: Row) => `${text(row.SBJ_NO)}-${text(row.DVCLS)}`;
	const sections = [...new Map(rows.map((row) => [id(row), row])).values()].sort((a, b) => (id(a) < id(b) ? -1 : 1));
	const names = new Map<string, string>();
	for (const row of sections) {
		const name = departmentName(row), english = text(row.DEPT_ENG_ABR_NM);
		// The code of a major begins with that of its department, which may have the same name in English.
		const parent = row.MJR_NM && sections.find(({ OPEN_DPTMJR_CD }) => OPEN_DPTMJR_CD === text(row.OPEN_DPTMJR_CD).slice(0, -2));
		names.set(name, COLLEGES[name] ?? (parent && text(parent.DEPT_ENG_ABR_NM) === english ? `${english} (Major)` : english || name));
	}
	for (const name of [...names.keys()].sort()) numbers[name] ??= Math.max(0, ...Object.values(numbers)) + 1;

	const convert = (locale: Locale): Catalog => ({
		data: sections.map((row): Lecture => {
			const prof = [...new Set(text(row.PROF_KOR_DSC).split(', ').filter(Boolean))];
			return {
				title: (locale === 'en' && text(row.SBJ_ENG_NM)) || text(row.SBJ_NM),
				type: typeOf(row, locale),
				code: text(row.SBJ_NO),
				group: text(row.DVCLS),
				...(row.plans && { plan: row.plans[locale] }),
				dept: numbers[departmentName(row)],
				...(prof.length && { prof }),
				where: parseRooms(text(row.ROOM_KOR_DSC), locale),
				time: parseTimes(text(row.TMTBL_KOR_DSC)),
				credit: Number(row.CDT) || 0,
				...(Number(row.ALL_FULL_PCNT) > 0 && { cap: Number(row.ALL_FULL_PCNT), reg: Number(row.TKCRS_PCNT) || 0 })
			};
		}),
		version,
		deptMap: Object.fromEntries([...names].map(([name, english]) => [numbers[name], locale === 'ko' ? name : english]))
	});
	return { ko: convert('ko'), en: convert('en') };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [terms = '', folder = 'node_modules/.cache/dongguk'] = process.argv.slice(2);
	if (!/^20\d\d_[1-4](?:,20\d\d_[1-4])*$/.test(terms)) throw new Error('node crawler/dongguk.ts <terms> [folder], such as 2026_3,2026_4');
	mkdirSync(folder, { recursive: true });
	const departments = 'src/schools/dongguk/departments.json';
	const numbers: Record<string, number> = existsSync(departments) ? JSON.parse(readFileSync(departments, 'utf8')) : {};
	let ask: Awaited<ReturnType<typeof visit>> | undefined;
	const saved: string[] = [];
	for (const term of terms.split(',')) {
		const file = join(folder, `courses_${term}.json`);
		if (!existsSync(file)) {
			const rows = parseRows(await (ask ??= await visit())(term));
			if (!rows) {
				console.log(`${term}: not shown by the list`);
				continue;
			}
			writeFileSync(file, JSON.stringify(rows));
		}
		const catalogs = toCatalogs(JSON.parse(readFileSync(file, 'utf8')), numbers, Math.round(statSync(file).mtimeMs));
		for (const locale of ['ko', 'en'] as const) {
			keepReports('dongguk', term, locale, catalogs[locale]);
			mkdirSync(`static/dongguk/${locale}`, { recursive: true });
			writeFileSync(`static/dongguk/${locale}/result_${term}.json`, JSON.stringify(catalogs[locale]));
		}
		const { data } = catalogs.ko;
		console.log(`${term}: ${data.length} courses, ${data.filter(({ time }) => time.length).length} with a time, ${data.filter(({ where }) => where).length} with a room`);
		saved.push(term);
	}
	writeFileSync(departments, JSON.stringify(numbers, null, '\t') + '\n');
	addTerms('dongguk', saved);
}
