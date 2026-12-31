/**
 * Saves the catalogs of the University of Seoul from the lists of courses that it puts on its public board (개설교과목),
 * without signing in: `node crawler/uos.ts 2026_3,2026_4 [folder]`. The downloaded sheets are kept in the folder, and read
 * from there if they are in it.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { read, utils } from 'xlsx';
import type { Locale } from '../src/lib/core/preferences.ts';
import type { Catalog, Lecture, TimeSlot } from '../src/lib/core/types.ts';
import { withBuilding } from '../src/schools/uos/places.ts';
import { request } from './retry.ts';
import { addTerms } from './semesters.ts';
import { cleanField, keepReports } from './plan-reports.ts';

/** There is no term, section or assessment information in the School of Economics curriculum. */
export function economicsCourses(html: string) {
	const courses = new Map<string, { title: string; overview: string }>();
	for (const [, item] of html.matchAll(/<li class="sl-course-item">([\s\S]*?)<\/li>/g)) {
		const code = /class="sl-course-item__code">\((\d+)\)/.exec(item)?.[1];
		const title = cleanField(/class="sl-course-item__name">([\s\S]*?)<\/span>/.exec(item)?.[1] ?? '');
		const overview = cleanField(/class="sl-course-item__content">([\s\S]*?)<\/p>/.exec(item)?.[1] ?? '');
		if (code && title && overview) courses.set(code, { title, overview });
	}
	return courses;
}

export function addCourseOutlines(catalog: Catalog, courses: ReturnType<typeof economicsCourses>) {
	const normalize = (s: string) => s.normalize('NFKC').replace(/\s+/g, '');
	for (const section of catalog.data) {
		const course = courses.get(section.code ?? '');
		if (course && normalize(section.title) === normalize(course.title)) {
			section.plan = { scope: 'course', overview: course.overview };
		}
	}
}

const SITE = 'https://www.uos.ac.kr';
/** What the site adds for a visitor who has not signed in, after it has looked for a sign-in. */
const VISITOR = 'identified=anonymous';

/** The headings of the columns that are kept. The others are about seats and about who may take a course. */
const COLUMNS = { dept: '학부(과)', type: '교과구분', code: '교과번호', group: '분반', title: '교과목명', credit: '학점', time: '수업시간(강의실)' } as const;

export type Row = Record<keyof typeof COLUMNS, string>;

const TERMS: [part: RegExp, term: number][] = [[/1\s*학기/, 1], [/여름\s*계절/, 2], [/2\s*학기/, 3], [/겨울\s*계절/, 4]];

/** "2026_3" for "2026학년도 2학기 학부 강의시간표 안내(2026.7.31.기준)", and nothing for other posts. */
export function termOf(title: string): string | null {
	const [, year, part] = /(20\d\d)학년도\s*(.*?)\s*학부\s*강의\s*시간표/.exec(title) ?? [];
	const term = TERMS.find(([pattern]) => pattern.test(part ?? ''))?.[1];
	return term ? `${year}_${term}` : null;
}

const decode = (text: string) => text.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

/** The posts of the board with a list: `fnView('2', '104')` opens the one with the number 104. */
export function parsePosts(html: string): { term: string; seq: string }[] {
	return [...html.matchAll(/fnView\('\d+',\s*'(\d+)'\);">([\s\S]*?)<\/a>/g)].flatMap(([, seq, title]) => {
		const term = termOf(decode(title));
		return term ? [{ term, seq }] : [];
	});
}

/** The address of the list among the files of a post, "수강강좌 목록_20260731.xls", and not that of the periods or of telephone numbers. */
export function parseSheetLink(html: string): { url: string; type: string } | null {
	for (const [, url, name] of html.matchAll(/<a[^>]*href="([^"]*board-download\.do[^"]*)"[^>]*>([\s\S]*?)<\/a>/g)) {
		const [, type] = /수강강좌 목록.*\.(xlsx?)/.exec(decode(name)) ?? [];
		if (type) return { url: decode(url), type };
	}
	return null;
}

async function download(term: string, folder: string): Promise<string | null> {
	const ask = async (path: string) => {
		await new Promise((resolve) => setTimeout(resolve, 1000));
		return request(path, `${SITE}${path}&${VISITOR}`, { headers: { 'user-agent': 'course-catalog-script' } });
	};
	const board = 'list_id=CA2&menuid=2000003003002000000';
	const post = parsePosts(await (await ask(`/korFree/list.do?${board}`)).text()).find((post) => post.term === term);
	if (!post) return null;
	const link = parseSheetLink(await (await ask(`/korFree/view.do?${board}&seq=${post.seq}&sort=1`)).text());
	if (!link) throw new Error(`${term}: no list of courses in post ${post.seq}`);
	const file = join(folder, `courses_${term}.${link.type}`);
	writeFileSync(file, new Uint8Array(await (await ask(link.url)).arrayBuffer()));
	return file;
}

/** The sections in a list. */
export function readRows(sheet: Uint8Array): Row[] {
	const book = read(sheet);
	const rows = utils.sheet_to_json<string[]>(book.Sheets[book.SheetNames[0]], { header: 1, raw: false, defval: '' })
		.map((row) => row.map((cell) => String(cell).replace(/\s+/g, ' ').trim()));
	const headings = rows.findIndex((row) => row.includes(COLUMNS.code));
	const places = Object.entries(COLUMNS).map(([key, name]) => [key, rows[headings]?.indexOf(name) ?? -1] as const);
	if (places.some(([, at]) => at < 0)) throw new Error(`The columns are not those of a list of courses: ${rows[headings]}`);
	return rows.slice(headings + 1).map((row) => Object.fromEntries(places.map(([key, at]) => [key, row[at] ?? ''])) as Row).filter(({ code }) => code);
}

/**
 * When the periods begin and end, by the table that comes with the lists (수업시간 및 학부과 안내). It has 10 by day, and says
 * that the last of these is the first of 6 in the evening. The lists go on counting, so 11 is the second one of the evening.
 */
const PERIODS: [start: number, end: number][] = [
	...Array.from({ length: 10 }, (_, i): [number, number] => [540 + 60 * i, 590 + 60 * i]),
	[1125, 1170], [1175, 1220], [1220, 1265], [1270, 1315], [1315, 1360]
];

const DAYS = '월화수목금토일';

/** "월[6,7,8,9]/3-509,목[1,2]/3-509": the periods on a day and the room, for each time. */
const meetings = (text: string) => text.split(/,(?=[월화수목금토일]\[)/).map((part) => /^(.)\[([\d,]+)\](?:\/(.*))?$/.exec(part.trim())).filter((match) => match !== null);

/** Periods in a row are one class. */
export function parseTimes(text: string): TimeSlot[] {
	const slots: [date: number, start: number, end: number][] = [];
	for (const [, day, list] of meetings(text)) {
		const date = DAYS.indexOf(day);
		let before = 0;
		for (const period of [...new Set(list.split(',').map(Number))].sort((a, b) => a - b)) {
			const [start, end] = PERIODS[period - 1] ?? [];
			if (start === undefined) continue;
			if (before && period === before + 1) slots.at(-1)![2] = end;
			else if (!slots.some(([on, from, to]) => on === date && from <= start && start < to)) slots.push([date, start, end]);
			else continue;
			before = period;
		}
	}
	return slots.map(([date, start, end]) => ({ date, sh: Math.floor(start / 60), sm: start % 60, eh: Math.floor(end / 60), em: end % 60 }));
}

/** The rooms, one per line: "1-208". The English catalogs have the name of the building too. */
export function parseRooms(text: string, locale: Locale): string | null {
	const rooms = [...new Set(meetings(text).map(([, , , room = '']) => room.trim()).filter(Boolean))];
	return (locale === 'ko' ? rooms : rooms.map((room) => withBuilding(room, 'en'))).join('\n') || null;
}

const TYPES: Record<string, string> = {
	전공필수: 'Major Required',
	전공선택: 'Major Elective',
	교양필수: 'General Education Required',
	교양선택: 'General Education Elective',
	교직: 'Teacher Education'
};

/**
 * The lists are only in Korean. These are the names on the English pages of the university about its colleges
 * (https://www.uos.ac.kr/eng/web/contents/UOS_Academics_01_01 to _10). What has none there stays Korean.
 */
const DEPARTMENTS: Record<string, string> = {
	정경대학: 'College of Government and Economics',
	행정학과: 'Department of Public Administration',
	국제관계학과: 'Department of International Relations',
	경제학부: 'School of Economics',
	사회복지학과: 'Department of Social Welfare',
	세무학과: 'Department of Science in Taxation',
	경영대학: 'College of Business Administration',
	공과대학: 'College of Engineering',
	전자전기컴퓨터공학부: 'School of Electrical and Computer Engineering',
	화학공학과: 'Department of Chemical Engineering',
	기계정보공학과: 'Department of Mechanical and Information Engineering',
	신소재공학과: 'Department of Materials Science and Engineering',
	토목공학과: 'Department of Civil Engineering',
	인문대학: 'College of Humanities',
	영어영문학과: 'Department of English Language and Literature',
	국어국문학과: 'Department of Korean Language and Literature',
	국사학과: 'Department of Korean History',
	철학과: 'Department of Philosophy',
	중국어문화학과: 'Department of Chinese Language and Culture',
	자연과학대학: 'College of Natural Science',
	수학과: 'Department of Mathematics',
	통계학과: 'Department of Statistics',
	물리학과: 'Department of Physics',
	생명과학과: 'Department of Life Science',
	융합응용화학과: 'Department of Convergence and Applied Chemistry',
	환경원예학과: 'Department of Environmental Horticulture',
	도시과학대학: 'College of Urban Science',
	도시행정학과: 'Department of Urban Administration',
	도시사회학과: 'Department of Urban Sociology',
	건축공학전공: 'School of Architecture (Architectural Engineering)',
	건축학전공: 'School of Architecture (Architecture)',
	도시공학과: 'Department of Urban Planning and Design',
	교통공학과: 'Department of Transportation Engineering',
	조경학과: 'Department of Landscape Architecture',
	환경공학부: 'School of Environmental Engineering',
	공간정보공학과: 'Department of Geoinformatics',
	소방방재학과: 'Department of Fire Protection Engineering',
	예술체육대학: 'College of Arts and Sports',
	음악학과: 'Department of Music',
	산업디자인전공: 'Department of Design (Industrial Design)',
	시각디자인전공: 'Department of Design (Visual Design)',
	조각학과: 'Department of Sculpture',
	스포츠과학과: 'Department of Sport Science',
	자유융합대학: 'College of Free Convergence',
	융합바이오헬스전공: 'Convergence Bio-Health Major',
	첨단인공지능전공: 'Advanced Artificial Intelligence Major',
	지능형반도체전공: 'Intelligent Semiconductor Major',
	인공지능융합대학: 'College of Artificial Intelligence',
	인공지능학과: 'Department of Artificial Intelligence',
	컴퓨터과학부: 'School of Computer Science',
	교양교육부: 'School of Liberal Arts',
	교양영어: 'Division of General English',
	교양물리: 'Division of General Physics',
	의사소통교실: 'Division of Writing and Communication'
};

/**
 * Both catalogs of a term. `numbers` are those of the departments by their Korean name, which go on
 * with every new one, as timetables and links are saved with them.
 */
export function toCatalogs(rows: Row[], numbers: Record<string, number>, version: number): Record<Locale, Catalog> {
	const sorted = [...rows].sort((a, b) => (a.code + a.group < b.code + b.group ? -1 : 1));
	for (const name of [...new Set(sorted.map(({ dept }) => dept))].sort()) numbers[name] ??= Math.max(0, ...Object.values(numbers)) + 1;
	const convert = (locale: Locale): Catalog => ({
		data: sorted.map((row): Lecture => ({
			title: row.title,
			type: locale === 'ko' ? row.type : (TYPES[row.type] ?? row.type),
			code: row.code,
			group: row.group,
			dept: numbers[row.dept],
			where: parseRooms(row.time, locale),
			time: parseTimes(row.time),
			credit: Number(row.credit) || 0
		})),
		version,
		deptMap: Object.fromEntries(sorted.map(({ dept }) => [numbers[dept], locale === 'ko' ? dept : (DEPARTMENTS[dept] ?? dept)]))
	});
	return { ko: convert('ko'), en: convert('en') };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [terms = '', folder = 'node_modules/.cache/uos'] = process.argv.slice(2);
	mkdirSync(folder, { recursive: true });
	const departments = 'src/schools/uos/departments.json';
	const numbers: Record<string, number> = existsSync(departments) ? JSON.parse(readFileSync(departments, 'utf8')) : {};
	const saved: string[] = [];
	const source = join(folder, 'economics.html');
	let curriculum: ReturnType<typeof economicsCourses> | undefined;
	for (const term of terms.split(',').filter(Boolean).sort()) {
		const kept = readdirSync(folder).find((name) => new RegExp(`^courses_${term}\\.xlsx?$`).test(name));
		const file = kept ? join(folder, kept) : await download(term, folder);
		if (!file) {
			console.log(`${term}: not published`);
			continue;
		}
		const catalogs = toCatalogs(readRows(new Uint8Array(readFileSync(file))), numbers, Math.round(statSync(file).mtimeMs));
		if (!curriculum && (!kept || existsSync(source))) {
			const html = existsSync(source) ? readFileSync(source, 'utf8')
				: await (await request('UOS Economics', 'https://econ.uos.ac.kr/undergraduate-curriculum')).text();
			curriculum = economicsCourses(html);
			if (!curriculum.size) throw new Error('UOS Economics curriculum changed');
			if (!existsSync(source)) writeFileSync(source, html);
		}
		for (const locale of ['ko', 'en'] as const) {
			if (curriculum) addCourseOutlines(catalogs[locale], curriculum);
			keepReports('uos', term, locale, catalogs[locale]);
			mkdirSync(`static/uos/${locale}`, { recursive: true });
			writeFileSync(`static/uos/${locale}/result_${term}.json`, JSON.stringify(catalogs[locale]));
		}
		const { data } = catalogs.ko;
		console.log(`${term}: ${data.length} courses, ${data.filter(({ time }) => time.length).length} with a time, ${data.filter(({ where }) => where).length} with a room`);
		saved.push(term);
	}
	if (!saved.length) throw new Error('No courses');
	writeFileSync(departments, JSON.stringify(numbers, null, '\t') + '\n');
	addTerms('uos', saved);
}
