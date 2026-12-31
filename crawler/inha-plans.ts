/** The official Inha print action is either an engineering report or an XML
 * data source selected by the university's report viewer. */
import type { Lecture } from '../src/lib/core/types.ts';
import { parseTermKey } from '../src/lib/core/terms.ts';
import { cleanPlan, plain, rows, week, weights } from './plan-text.ts';
import { request } from './retry.ts';

export async function inhaReport({ syllabus }: Lecture) {
	if (!syllabus) return;
	const url = new URL(syllabus);
	if (!['https://abeek.inha.ac.kr', 'https://sugang.inha.ac.kr'].includes(url.origin)) return;
	const viewer = await request('Inha print view', url);
	const engineering = url.hostname === 'abeek.inha.ac.kr';
	const text = new TextDecoder(engineering ? 'utf8' : 'euc-kr').decode(await viewer.arrayBuffer());
	if (engineering) return text.includes('강의개요') ? text : undefined;
	const path = /ViewerReportInForm\("[^"]+","([^"]+)"/.exec(text)?.[1];
	if (!path || new URL(path, url).origin !== url.origin) return;
	const report = await request('Inha course report', new URL(path, url), {
		headers: { referer: syllabus, cookie: viewer.headers.getSetCookie().map((x) => x.split(';')[0]).join('; ') }
	});
	const bytes = new Uint8Array(await report.arrayBuffer());
	const charset = /utf-8/i.test(new TextDecoder().decode(bytes.subarray(0, 99))) ? 'utf8' : 'euc-kr';
	const xml = new TextDecoder(charset).decode(bytes);
	if (xml.includes('<MAIN>')) return xml;
}

function engineeringPlan(html: string, lecture: Lecture, semester: string) {
	const table = rows(html);
	const field = (key: string) => {
		const row = table.find((r) => r.includes(key));
		return row?.[row.indexOf(key) + 1];
	};
	if (field('교과목코드') !== lecture.code || field('분반') !== lecture.group
		|| !html.includes('hdnYearTerm_0" value="' + semester + '"')) return;
	const grading = table.findIndex(([label]) => label === '평가기준');
	const labels = table[grading]?.slice(1, 8);
	const weeks = table.flatMap(([n, type, text], i) => {
		if (type !== '강의주제' || !/^\d+$/.test(n)) return [];
		const content = table[i + 1], exam = table[i + 2];
		return [week(n, text, content?.[0] === '강의내용' ? content[1] : '', exam?.[0] === '시험과제' ? exam[1] : '')];
	});
	const after = (label: string) => {
		const i = table.findIndex(([name]) => name === label);
		const content: string[] = [];
		if (i >= 0) for (const row of table.slice(i + 1)) {
			if (!/^\d+$/.test(row[0])) break;
			content.push(row[1]);
		}
		return content.join('\n');
	};
	return cleanPlan({
		overview: field('강의개요'), objectives: after('교과목 학습성과'), textbooks: after('주교재'),
		grading: [labels && weights(labels.map((label, i) => [label, table[grading + 1]?.[i]])), field('평가기준 세부내역')].filter(Boolean).join('\n'),
		weeks
	});
}

const xmlField = (xml: string, name: string) =>
	plain(new RegExp('<' + name + '(?:\\s+[^>/]*)?>([\\s\\S]*?)</' + name + '>').exec(xml)?.[1]);

export function inhaPlan(xml: string, lecture: Lecture, term: string) {
	const { year, term: part } = parseTermKey(term);
	const semester = String(year) + (part < 3 ? '1' : '2');
	if (lecture.syllabus?.startsWith('https://abeek.inha.ac.kr/')) {
		const url = new URL(lecture.syllabus);
		if (url.searchParams.get('yearterm') !== semester || url.searchParams.get('haksu_no') !== lecture.code
			|| url.searchParams.get('bunban') !== lecture.group) return;
		return engineeringPlan(xml, lecture, semester);
	}
	const main = /<MAIN>([\s\S]*?)<\/MAIN>/.exec(xml)?.[1];
	if (!main || xmlField(main, 'HAKSU_NO') !== lecture.code) return;
	const get = (name: string) => xmlField(main, name);
	if (!get('YEARTERM') && get('KSYNOPSIS') && get('KWAMOK_KNAME').replace(/\s/g, '') === lecture.title.replace(/\s/g, '')) {
		const plan = cleanPlan({ overview: get('KSYNOPSIS') });
		if (plan) plan.scope = 'course';
		return plan;
	}
	const matches = (partXml: string) => xmlField(partXml, 'YEARTERM') === semester &&
		xmlField(partXml, 'SEASON_YN') === (part % 2 ? 'N' : 'Y') &&
		xmlField(partXml, 'HAKSU_NO') === lecture.code && xmlField(partXml, 'BUNBAN') === lecture.group;
	if (!matches(main)) return;
	const scale = { MID: '중간고사', LAST: '기말고사', REPORT: '과제', ATTEND: '출석', QUIZ: '퀴즈', DISCUSSION: '토론', ETC: '기타' };
	const grading = weights(Object.entries(scale).map(([key, label]) => [label, get('SHARE_' + key)]));
	// A dated correction in the notice supersedes the original pair still
	// printed in the week rows. Only take a replacement in the same order.
	const notice = get('NOTICE').split('\n');
	const revision = notice.findLastIndex((line, i) =>
		line.includes('[' + year + '.') && line.includes('수정]') && /중간고사.+기말고사/.test(notice[i - 1] ?? ''));
	const corrected = revision < 0 ? null :
		/수정\]\s*(?:중간고사(?:는)?\s*)?(\d{1,2}월.+?시(?:\s*\d+분)?),\s*기말고사(?:는)?\s*(\d{1,2}월.+?시(?:\s*\d+분)?)(?:에 진행 예정)?$/.exec(notice[revision]);
	const weeks = [...xml.matchAll(/<INFO>([\s\S]*?)<\/INFO>/g)].filter(([, s]) => matches(s))
		.map(([, s]) => {
			const theme = xmlField(s, 'THEME');
			if (revision >= 0 && /^(중간|기말)고사$/.test(theme)) {
				return week(xmlField(s, 'WEEK'), theme, corrected?.[theme === '중간고사' ? 1 : 2] ?? '');
			}
			return week(xmlField(s, 'WEEK'), theme, xmlField(s, 'CONTENT'));
		});
	return cleanPlan({
		overview: get('OVERVIEW'), objectives: get('OBJECT'), textbooks: get('MAIN_BOOK'),
		grading: [grading, get('SHARE_DETAIL'), notice[revision]].filter(Boolean).join('\n'), weeks
	});
}
