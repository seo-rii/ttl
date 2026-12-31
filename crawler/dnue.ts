/**
 * DNUE posts one Excel grid per term, with the five weekdays as sheets.
 * node crawler/dnue.ts 2026_1,2026_3 [cache]
 * The grid has no course numbers or credits. courses.json assigns stable local DN numbers
 * and uses the admission-year tables linked from graduation.json. Keep numbers across terms.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import XLSX from 'xlsx';
import type { Catalog, Lecture, TimeSlot } from '../src/lib/core/types.ts';
import courses from '../src/schools/dnue/courses.json' with { type: 'json' };
import { building, namedPlace, shortPlace } from '../src/schools/dnue/places.ts';
import { DEPARTMENTS, TYPES } from '../src/schools/dnue/short.ts';
import { request } from './retry.ts';
import { addTerms } from './semesters.ts';
import { hwpPdfRuns } from './hwp-pdf.ts';

const announcements: Record<string, number> = { '2026_1': 17768, '2026_3': 18603 };
const site = 'https://www.dnue.ac.kr';
const plain = (value: string) => value.replace(/[\s,·.․]/g, '');
const table = new Map(Object.entries(courses).map(([title, [code, credit, type]]) =>
	[plain(title), { title, code: String(code), credit: Number(credit), type: String(type) }]));

// Variations and typos in the 2026 sheets. Use the curriculum spelling across all meetings.
const variants: Record<string, string> = {
	기하학과기하교욱: '기하학과기하교육', '무용지도법(리듬)': '무용지도법(리듬활동)', '믕악의이해(양악)': '음악의이해(양악)',
	미래사화와진로탐색: '미래사회와진로탐색', 민주시민교론: '민주시민교육론', 생활속물리탐구: '생활속의물리탐구',
	영어교실담화와상오작용: '영어교실담화와상호작용', '인간-동물-식물-자연연합교육': '인간-동물-식물-자연연합교육(HAPNB교육)',
	초등수학교육과정의해: '초등수학교육과정의이해', 초등화학리교육: '초등화학교육', 한국사와셰게문화사: '한국사와세계문화사'
};

const cell = (v: unknown) => String(v ?? '').trim();
const compact = (v: unknown) => cell(v).replace(/\s+/g, '');

// 교과목개요 by admission year. A class in its fourth year in 2026
// follows the 2023 curriculum, even when its name appears in both PDFs.
const descriptions: Record<number, number> = { 2023: 11901, 2024: 14704, 2025: 16104, 2026: 17665 };
const curriculumNames: Record<string, string> = {
	생활속물리탐구: '생활속의물리탐구',
	음악교과서분석및지도법: '음악교과서분석및지도',
	'과학교과교재연구및지도법Ⅰ(물리지구과학)': '과학교과교재연구및지도법Ⅰ',
	'과학교과교재연구및지도법Ⅱ(생물화학)': '과학교과교재연구및지도법Ⅱ'
};

export function dnueDescriptions(pdf: Buffer) {
	const pages = hwpPdfRuns(pdf);
	if (!compact(pages[0]?.map((run) => run.text).join('')).startsWith('【교과목개요】')) {
		throw new Error('Unexpected DNUE curriculum PDF');
	}
	const result = new Map<string, string>();
	const ambiguous = new Set<string>();
	let title = '', body = '';
	function finish() {
		const overview = body.trim().replace(/\s+/g, ' ');
		if (title && overview.length > 20 && !/@|https?:|010-\d/.test(overview)) {
			const names = title === '건강과스포츠ⅠⅡ' ? ['건강과스포츠Ⅰ', '건강과스포츠Ⅱ'] : [curriculumNames[title] ?? title];
			for (const name of names) {
				if (result.has(name) && result.get(name) !== overview) ambiguous.add(name);
				result.set(name, overview);
			}
		}
		title = body = '';
	}
	for (const runs of pages) {
		const lines: { x: number; y: number; text: string }[] = [];
		for (const { x, y, text } of runs) {
			const last = lines.at(-1);
			if (last && last.y === y) last.text += text;
			else lines.push({ x, y, text });
		}
		// Hancom can emit the lower table before the upper table on a page.
		for (const { x, text } of lines.sort((a, b) => a.y - b.y)) {
			const line = text.trim();
			if (!line) continue;
			// Instructional text begins at x=271 or an indented position. Section
			// headings are outside the table, and department names are at x>4300.
			// A description may continue below the next page's heading.
			if (x < 260 || x > 4300 || compact(line) === '개요' || /^[◉▪]/.test(line)) continue;
			if (line.startsWith('◇')) {
				finish();
				title = plain(line.slice(1).replace(/\(\s*[A-Za-z][^가-힣]*$/, '').replace(/ㆍ/g, '·'));
			} else if (title && (body || !/^\(\s*[A-Za-z]/.test(line))) {
				// A physical line can end in the middle of a Korean word. The
				// document encodes its own whitespace, including trailing spaces.
				body += text;
			}
		}
	}
	finish();
	for (const key of ambiguous) result.delete(key);
	if (!result.size) throw new Error('No DNUE course descriptions');
	return result;
}

export async function loadDnueDescriptions(folder: string) {
	const plans = new Map<number, Map<string, string>>();
	for (const [year, post] of Object.entries(descriptions)) {
		const file = join(folder, 'curriculum-' + year + '.pdf');
		try {
			if (existsSync(file)) {
				plans.set(Number(year), dnueDescriptions(readFileSync(file)));
				continue;
			}
			const url = site + '/kor/CMS/Board/Board.do?board_seq=' + post + '&mCode=MN120&mgr_seq=77&mode=view';
			const html = await (await request('DNUE curriculum ' + year, url, {}, [1000])).text();
			const link = /href="(\/kor\/ajx_json\/UploadMgr\/downloadRun\.do\?qcode=[\w=+/%-]+)"[^>]*>[^<]*교과목개요\d?\((\d+)학번\)\.pdf/i.exec(html);
			if (!link || link[2] !== year) throw new Error('Wrong DNUE attachment for ' + year);
			const bytes = Buffer.from(await (await request('DNUE PDF ' + year, site + link[1], {}, [1000])).arrayBuffer());
			plans.set(Number(year), dnueDescriptions(bytes));
			writeFileSync(file, Uint8Array.from(bytes));
		} catch (error) {
			console.warn('Skipping DNUE curriculum ' + year, error);
		}
	}
	return plans;
}

export function addDnueDescriptions(lectures: Lecture[], term: string, plans: Map<number, Map<string, string>>) {
	for (const lecture of lectures) {
		const grade = Number(lecture.group?.split('-')[0]);
		const year = Number(term.slice(0, 4)) - grade + 1;
		const overview = plans.get(year)?.get(plain(lecture.title));
		if (overview) lecture.plan = { scope: 'course', overview };
	}
}

interface Offering {
	lecture: Lecture;
	rooms: Set<string>;
	teachers: Set<string>;
}

// The final notices pair physics and chemistry on odd weeks, biology and earth science
// on even weeks. Spring names the topics. Fall lists just the corresponding lab rooms.
const labWeeks: Record<string, 'odd' | 'even'> = {
	미242: 'odd', 미243: 'odd', 미346: 'odd', 미531: 'even', 미438: 'even', 미445: 'even'
};

function blocks(time: TimeSlot[]) {
	const result: TimeSlot[] = [];
	for (const slot of time.sort((a, b) => a.date - b.date || a.sh - b.sh)) {
		const last = result.at(-1);
		if (last && last.date === slot.date && last.eh + 1 === slot.sh && last.week === slot.week && last.room === slot.room) last.eh = slot.eh;
		else result.push({ ...slot });
	}
	return result;
}

// The exam grids are PDFs, unlike the weekly Excel timetable. These are the
// reviewed 2026 sittings from the attachments linked by dnue/exams.json.
// Use the last page for the two grade-specific room lists and elective rooms.
// A numbered class is a concentration. A string denotes an elective group
// exactly as the catalog names it, with a room of its own.
type Sitting = [grade: number, hour: number, title: string, teachers: string, classes: number[] | string, room?: string];
type ExamPlan = { rooms: [string[], string[]]; days: Record<string, Sitting[]> };
const finals: Record<string, ExamPlan> = {
	// 18302, pp. 1–3. Omit the 25-minute papers in period 7 without exact start times.
	'2026_1': {
		rooms: [
			'인203 인205 인206 인212 인303 인306 인314 교602 교604 교611 교703 교704 교705 특308'.split(' '),
			'인203 인205 인206 인212 인312 인303 인306 인314 교602 교604 교611 교703 교705 특308'.split(' ')
		],
		days: {
			'2026-06-15': [
				[4, 10, '초등영어교육론', '임재현', [9, 12]],
				[4, 10, '초등영어교육론', '김영민', [13, 14]],
				[4, 11, '영어교과교재연구및지도법', '양재석', [2, 3, 4, 5, 6]],
				[4, 11, '교직실무', '김경원', [11, 12]],
				[4, 14, '통합교과교육론', '김미진', [12, 14]],
				[2, 15, '음악교과교재연구및지도법', '김진경', [2, 3, 4, 5, 6, 7]],
				[2, 15, '의사소통의이해', '박종호', '8-10,14', '교602'],
				[2, 15, '의사소통의이해', '박종호', '11-13', '교604'],
				[3, 16, '생활지도및상담', '최준섭', [1, 3, 4]],
				[3, 16, '생활지도및상담', '윤선주', [2]],
				[3, 16, '초등과학교육론', '이현동', [7, 8, 9, 10, 11]],
				[3, 17, '초등미술교육론', '백중열', [8, 9, 10, 11, 13]],
				[3, 17, '초등미술교육론', '김황기', [12]],
				[3, 17, '초등미술교육론', '김지원', [14]]
			],
			'2026-06-16': [
				[1, 10, '한국사와세계문화사', '정용범', [1, 2, 3]],
				[1, 10, '한국사와세계문화사', '이지숙', [4]],
				[1, 10, '현대수학의이해', '박예지', [6, 7]],
				[1, 10, '논리와비판적사고', '이향연', '8-9,13-14', '교602'],
				[1, 10, '논리와비판적사고', '이향연', '10-12', '교604'],
				[1, 10, '한국의사상과전통문화', '박장원', '8-14', '교611'],
				[1, 11, '경제금융질서와국제관계', '최봉제', [8, 10]],
				[1, 11, '경제금융질서와국제관계', '김재근', [9, 11, 12, 13, 14]],
				[1, 11, '음악의이해(국악)', '정효성', '1-3', '교1103'],
				[1, 11, '음악의이해(국악)', '정효성', '4-7', '교1103'],
				[1, 11, '미술의이해', '정효찬', '1-7', '교1102'],
				[1, 11, '창의성깨우기프로젝트', '노창환', '2,4-5', '교1104'],
				[2, 14, '교육과정', '김영실', [4, 5, 7]],
				[2, 14, '교육행정및교육경영', '주현준', '8,14', '교602'],
				[2, 14, '교육행정및교육경영', '주현준', '9,13', '교604'],
				[2, 14, '교육행정및교육경영', '주현준', '10', '교611'],
				[2, 14, '교육행정및교육경영', '주현준', '11-12', '교703'],
				[2, 14, '교육사회', '조승우', '9', '교705'],
				[2, 15, '교육철학및교육사', '박지원', [2, 3]],
				[2, 15, '실과교과교재연구및지도법', '정진현,손장호', [8]],
				[2, 15, '실과교과교재연구및지도법', '손장호,박준영', [9, 10, 11]],
				[2, 15, '실과교과교재연구및지도법', '손장호,양용명', [12, 13, 14]],
				[3, 16, '초등국어교육론', '진선희', [3, 4]],
				[3, 16, '초등국어교육론', '하근희', [5, 6]],
				[3, 16, '초등도덕교육론', '지현아', [1, 2]],
				[3, 16, '초등도덕교육론', '박영주', [7]],
				[3, 17, '체육교과교재연구및지도법', '최흥섭', [8, 9, 10, 12, 14]]
			],
			'2026-06-17': [
				[1, 10, '대구지리기행', '김갑철', '1-7', '인203'],
				[1, 10, '다문화사회와글로벌이슈', '이화용', '1-2,6', '인206'],
				[1, 10, '다문화사회와글로벌이슈', '이화용', '3-5,7', '인303'],
				[1, 11, '현대사회와윤리인성', '이병탁', [6, 7]],
				[1, 11, '현대사회와윤리인성', '박장원', [2, 3, 4, 5]],
				[2, 14, '초등실과교육론', '김유정,윤남희', [1, 2, 3, 4, 5, 6, 7]],
				[2, 14, '교육심리', '문은주', [11]],
				[2, 15, '철학의이해', '이병탁', [2]],
				[2, 15, '철학의이해', '이향연', [7]],
				[2, 15, '초등수학교육론', '박예지,김용대', [10]],
				[2, 15, '초등수학교육론', '김용대', [13]],
				[3, 16, '교육법과교육정책', '김경원', '8-9', '인203'],
				[3, 16, '교육법과교육정책', '김경원', '10-11,13-14', '인206'],
				[3, 16, '교육평가', '장윤선', '8,13-14', '인212'],
				[3, 16, '교육평가', '장윤선', '9,11-12', '인303'],
				[3, 16, '교육평가', '장윤선', '10', '인306'],
				[3, 17, '미술교과교재연구및지도법', '한경희', [1, 3]],
				[3, 17, '미술교과교재연구및지도법', '노혜지', [5]]
			],
			'2026-06-18': [
				[1, 10, '자연과학개론', '박순영', [1, 2, 3, 4, 5, 6, 7]],
				[1, 11, '자연과학개론', '신민현,이수빈', [1, 2, 3, 4, 5, 6, 7]],
				[1, 11, '교육학개론', '손은애', [11, 12]],
				[3, 15, '사회과교과교재연구및지도법', '김갑철', [8, 9, 10, 11, 12, 13, 14]],
				[3, 16, '국어교과교재연구및지도법', '이세미', [8, 9]],
				[3, 16, '국어교과교재연구및지도법', '김은지', [10]],
				[3, 16, '국어교과교재연구및지도법', '박창균', [11, 13]],
				[3, 16, '국어교과교재연구및지도법', '최선희', [12, 14]],
				[3, 17, '초등사회과교육론', '장혁준', [2, 5, 7]],
				[3, 17, '도덕교과교재연구및지도법', '박영주', [14]]
			]
		}
	},
	// 19222, pp. 1–5. Omit 통합교과교육론 classes 1 and 5 (instructor mismatch).
	'2026_3': {
		rooms: [
			'인203 인205 인211 인212 인303 인304 인306 인307 인312 인314 교703 교704 교705 특308'.split(' '),
			'인203 인205 인211 인212 인206 인303 인304 인306 인307 인312 인314 교703 교705 특308'.split(' ')
		],
		days: {
			'2026-12-15': [
				[1, 10, '경제금융질서와국제관계', '김재근', [1, 2, 3, 6, 7]],
				[1, 10, '경제금융질서와국제관계', '최봉제', [4, 5]],
				[1, 10, '한국사와세계문화사', '정용범', [9]],
				[1, 10, '한국사와세계문화사', '이지숙', [10, 13]],
				[1, 11, '음악의이해(국악)', '정효성', '8-11', '교1103'],
				[1, 11, '음악의이해(국악)', '정효성', '12-14', '교1103'],
				[1, 11, '미술의이해', '정효찬', '8-11', '인211'],
				[1, 11, '미술의이해', '정효찬', '12-14', '인212'],
				[1, 11, '창의성깨우기프로젝트', '노창환', '8-10', '교704'],
				[1, 11, '창의성깨우기프로젝트', '노창환', '11-14', '교705'],
				[4, 11, '미래사회와진로탐색', '정남용', [10, 11, 12, 14]],
				[2, 14, '교육심리', '권예지', [1]],
				[2, 14, '교육심리', '조은혜', [2, 7]],
				[2, 14, '교육심리', '유신복', [3, 5]],
				[2, 14, '교육심리', '문은주', [4, 6]],
				[2, 15, '초등실과교육론', '김유정,윤남희', [8, 10, 12, 14]],
				[2, 15, '초등실과교육론', '김유정,이하나', [9, 11]],
				[2, 15, '초등실과교육론', '김지연,이하나', [13]],
				[3, 16, '도덕교과교재연구및지도법', '권재은', [5, 6]],
				[3, 16, '도덕교과교재연구및지도법', '박영주', [7]],
				[3, 16, '영어교과교재연구및지도법', '양재석', [8, 9, 10, 11, 13, 14]],
				[3, 17, '국어교과교재연구및지도법', '하근희', [1, 7]],
				[3, 17, '국어교과교재연구및지도법', '최선희', [2, 5]],
				[3, 17, '국어교과교재연구및지도법', '진선희', [3, 4]],
				[3, 17, '국어교과교재연구및지도법', '이세미', [6]],
				[3, 17, '생활지도및상담', '윤선주', [10]]
			],
			'2026-12-16': [
				[1, 10, '자연과학개론', '박순영', [8, 9, 10, 11, 12, 13, 14]],
				[1, 11, '자연과학개론', '최진경,신민현', [8, 9, 10, 11, 12, 13, 14]],
				[2, 14, '미래형수업과교실영어', '김지현', [8, 10, 13, 14]],
				[2, 14, '교육행정및교육경영', '주현준', '1-2', '인203'],
				[2, 14, '교육행정및교육경영', '주현준', '3', '인205'],
				[2, 14, '교육행정및교육경영', '주현준', '4,7', '인211'],
				[2, 14, '교육행정및교육경영', '주현준', '5-6', '인212'],
				[2, 15, '미술교과교재연구및지도법', '백중열', [8, 9, 10, 11]],
				[2, 15, '미술교과교재연구및지도법', '한경희', [13]],
				[2, 15, '미술교과교재연구및지도법', '박경재', [14]],
				[3, 16, '과학교과교재연구및지도법Ⅱ', '송나윤', [7, 8, 9, 10, 11, 12, 13, 14]],
				[3, 17, '초등국어교육론', '김은지', [8]],
				[3, 17, '초등국어교육론', '박종호', [10]],
				[3, 17, '초등국어교육론', '천해주', [12]],
				[3, 17, '초등국어교육론', '이수진', [13, 14]]
			],
			'2026-12-17': [
				[1, 10, '현대수학의이해', '박예지', [8, 12]],
				[1, 10, '논리와비판적사고', '이향연', '1-3', '인203'],
				[1, 10, '논리와비판적사고', '이향연', '4-7', '인211'],
				[1, 10, '한국의사상과전통문화', '박장원', '1-7', '인212'],
				[1, 11, '현대사회와윤리인성', '박장원', [8, 10]],
				[1, 11, '현대사회와윤리인성', '소병선', [9, 11]],
				[1, 11, '현대사회와윤리인성', '이병탁', [12, 13, 14]],
				[1, 11, '교육학개론', '조승우', [5]],
				[2, 14, '초등미술교육론', '김황기', [1]],
				[2, 14, '초등수학교육론', '박예지,김용대', [5, 7]],
				[2, 14, '초등수학교육론', '김용대', [6]],
				[2, 14, '교육철학및교육사', '박지원', [10, 14]],
				[2, 15, '철학의이해', '이병탁', [10]],
				[2, 15, '철학의이해', '이향연', [14]],
				[2, 15, '실과교과교재연구및지도법', '손장호,함형인', [1, 2, 3, 4, 5, 6, 7]],
				[3, 16, '사회과교과교재연구및지도법', '김갑철', [2, 3, 5, 6, 7]],
				[3, 16, '과학교과교재연구및지도법Ⅰ', '권유지', [1, 4, 11, 14]],
				[3, 17, '체육교과교재연구및지도법', '최흥섭', [1, 4, 5, 6, 7]],
				[3, 17, '초등사회과교육론', '장혁준', [8, 9, 12, 14]]
			],
			'2026-12-18': [
				[1, 10, '대구지리기행', '김갑철', '8-11', '인203'],
				[1, 10, '대구지리기행', '김갑철', '12-14', '인205'],
				[1, 11, '다문화사회와글로벌이슈', '이화용', '8-10', '인211'],
				[1, 11, '다문화사회와글로벌이슈', '이화용', '11-14', '인212'],
				[2, 14, '미래형수업과교실영어', '임재현', [9, 11, 12]],
				[3, 15, '초등도덕교육론', '차승주', [8, 10, 13]],
				[3, 15, '초등영어교육론', '임재현', [2, 3, 6]],
				[3, 16, '교육평가', '장윤선', '1,5,7', '인203'],
				[3, 16, '교육평가', '장윤선', '2-4', '인205'],
				[3, 16, '교육평가', '장윤선', '6', '인206'],
				[3, 16, '교육법과교육정책', '정은경', '1-3', '인211'],
				[3, 16, '교육법과교육정책', '정은경', '5-7', '인212'],
				[3, 17, '생활지도및상담', '최준섭', [9, 11, 14]]
			]
		}
	}
};

// The music paper covers both Korean music groups under one teacher. The
// science course has two separate papers in consecutive periods. Keep both.
export function addFinals(lectures: Lecture[], term: string) {
	const plan = finals[term];
	if (!plan) return;
	const bySection = new Map<string, Lecture | null>();
	for (const lecture of lectures) {
		const key = plain(lecture.title) + '/' + lecture.group;
		bySection.set(key, bySection.has(key) ? null : lecture);
	}
	for (const [on, sittings] of Object.entries(plan.days)) {
		const date = (new Date(on + 'T00:00:00Z').getUTCDay() + 6) % 7;
		for (const [grade, hour, title, teachers, classes, assigned] of sittings) {
			for (const section of typeof classes === 'string' ? [classes] : classes) {
				const shared = typeof section === 'string';
				const suffix = shared ? section : String(section).padStart(2, '0');
				const lecture = bySection.get(plain(title) + '/' + grade + '-' + suffix);
				if (!lecture || shared !== (lecture.dept === DEPARTMENTS.공통[0])) continue;
				if (!teachers.split(',').every((name) => lecture.prof?.includes(name))) continue;
				const room = shared ? assigned : plan.rooms[grade <= 2 ? 0 : 1][section - 1];
				if (!room || !building(room)) throw new Error('Unknown DNUE exam room for ' + title);
				const exams = lecture.examTimes ??= {};
				(exams.final ??= []).push({ date, on, sh: hour, sm: 0, eh: hour, em: 50, room });
			}
		}
	}
}

export function readWorkbook(bytes: Buffer, term: string, version: number) {
	const book = XLSX.read(bytes, { type: 'buffer' });
	const sections = new Map<string, Offering>();
	for (const [date, day] of [...'월화수목금'].entries()) {
		const sheet = book.Sheets[day];
		if (!sheet) throw new Error('Missing weekday: ' + day);
		const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, range: 0, defval: '' });
		const header = grid.findIndex((r) => compact(r[0]) === '학년');
		if (header < 0) throw new Error('Missing DNUE header: ' + day);
		const periods = Array.from({ length: 9 }, (_, i) => {
			const col = 3 + i * 4;
			const label = compact(grid[header][col]);
			const match = /^(\d)교시\((\d\d?):00~(\d\d?):50\)$/.exec(label);
			if (!match || +match[1] !== i + 1 || +match[2] !== +match[3] || +match[2] !== 9 + i ||
				compact(grid[header + 1][col + 2]) !== '강의실') throw new Error('Unexpected DNUE period: ' + label);
			return { col, hour: +match[2] };
		});
		// An A/B lab can occupy two rows. Expand only the row labels, never the actual class cells.
		for (const { s, e } of sheet['!merges'] ?? []) {
			if (s.c > 2 || s.r <= header + 1) continue;
			for (let i = s.r + 1; i <= e.r; i++) grid[i][s.c] = grid[s.r][s.c];
		}
		for (const row of grid.slice(header + 2)) {
			const grade = /^([1-4])학년$/.exec(compact(row[0]))?.[1];
			const number = compact(row[1]);
			const focus = compact(row[2]).replace(/[AB]$/, '');
			for (const { col, hour } of periods) {
				const rooms = cell(row[col + 2]).split(/\r?\n/).map(shortPlace).filter(Boolean);
				// Two columns for a title, or a vertically merged category followed by several electives.
				const title = compact(row[col + 1]) || compact(row[col]);
				if (!rooms.length && !cell(row[col + 3])) continue;
				if (!grade || !number || !title || !DEPARTMENTS[focus]) throw new Error('Missing DNUE class for ' + day + ' ' + title);
				const suffix = /\(([AB]|[\d,-]+)\)$/.exec(title)?.[1];
				const shared = suffix && /^\d/.test(suffix);
				const group = grade + '-' + (shared ? suffix : number.padStart(2, '0') + (suffix ?? ''));
				const dept = DEPARTMENTS[shared ? '공통' : focus][0];
				const name = title.replace(/\(([AB]|[\d,-]+)\)$/, '')
					.replace(/\((물리|생물|화학|지학|의생활|식생활|역사|지리|가창|이론|기악|음악|세계사|한국사)\)$/, '');
				const course = table.get(plain(variants[name] ?? name));
				if (!course) throw new Error('No curriculum entry for ' + title);
				const key = course.code + '/' + group;
				if (!sections.has(key)) {
					// 교직실무 was two credits through 2023, then split into 교직실무 and 디지털교육.
					const admitted = Number(term.slice(0, 4)) - Number(grade) + 1;
					const credit = course.title === '교직실무' && admitted <= 2023 ? 2 : course.credit;
					sections.set(key, { lecture: { ...course, credit, group, dept, time: [] }, rooms: new Set(), teachers: new Set() });
				}
				const item = sections.get(key)!;
				for (const room of rooms) {
					if (!building(room)) throw new Error('Unknown DNUE classroom: ' + room);
					item.rooms.add(room);
				}
				for (const prof of cell(row[col + 3]).split(/\r?\n/).map(cell).filter(Boolean)) item.teachers.add(prof);
				const { time } = item.lecture;
				if (!time.some((slot) => slot.date === date && slot.sh === hour)) {
					const slot: TimeSlot = { date, sh: hour, sm: 0, eh: hour, em: 50 };
					if (course.title === '자연과학개론') {
						if (rooms.length !== 1 || !labWeeks[rooms[0]]) throw new Error('Unknown science lab: ' + rooms);
						slot.room = rooms[0];
						slot.week = labWeeks[rooms[0]];
					}
					time.push(slot);
				}
			}
		}
	}
	if (!sections.size) throw new Error('Empty DNUE timetable');
	const catalog = (locale: 'ko' | 'en'): Catalog => ({
		version,
		deptMap: Object.fromEntries(Object.values(DEPARTMENTS).map(([id, ko, en]) => [id, locale === 'en' ? en : ko])),
		data: [...sections.values()].map(({ lecture, teachers, rooms }) => ({
			...lecture, type: locale === 'en' ? TYPES[lecture.type!] : lecture.type,
			time: blocks(lecture.time), where: [...rooms].map((room) => namedPlace(room, locale)).join('\n') || null,
			...(teachers.size && { prof: [...teachers] })
		}))
	});
	const ko = catalog('ko'), en = catalog('en');
	addFinals(ko.data, term);
	addFinals(en.data, term);
	return { ko, en };
}

async function download(term: string, file: string) {
	const id = announcements[term];
	const url = site + '/kor/CMS/Board/Board.do?board_seq=' + id + '&mCode=MN226&mgr_seq=30&mode=view';
	const html = await (await request('DNUE ' + term, url)).text();
	const link = /href="(\/kor\/ajx_json\/UploadMgr\/downloadRun\.do\?qcode=[\w=+/%-]+)"[^>]*>[^<]*강의시간표[^<]*\.xlsx/i.exec(html);
	if (!link) throw new Error('Missing timetable attachment: ' + url);
	const bytes = new Uint8Array(await (await request('DNUE workbook ' + term, site + link[1])).arrayBuffer());
	if (bytes[0] !== 80 || bytes[1] !== 75) throw new Error('Expected an Excel workbook: ' + url);
	writeFileSync(file, bytes);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [terms = '', folder = 'node_modules/.cache/dnue'] = process.argv.slice(2);
	const keys = [...new Set(terms.split(','))].sort();
	for (const key of keys) if (!Object.hasOwn(announcements, key)) throw new Error('No DNUE notice for ' + key);
	mkdirSync(folder, { recursive: true });
	const plans = await loadDnueDescriptions(folder);
	for (const key of keys) {
		const file = join(folder, key + '.xlsx');
		if (!existsSync(file)) await download(key, file);
		const result = readWorkbook(readFileSync(file), key, Math.round(statSync(file).mtimeMs));
		for (const locale of ['ko', 'en'] as const) {
			addDnueDescriptions(result[locale].data, key, plans);
			const dir = join('static/dnue', locale);
			mkdirSync(dir, { recursive: true });
			writeFileSync(join(dir, 'result_' + key + '.json'), JSON.stringify(result[locale]));
		}
		console.log(key + ': ' + result.ko.data.length + ' courses');
	}
	addTerms('dnue', keys);
}
