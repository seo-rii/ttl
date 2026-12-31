/**
 * Refresh the checked OC plan snapshot with node crawler/yonsei-plans.ts [folder].
 * This step needs Python with PyMuPDF. A regular catalog import uses the snapshot
 * without needing PDF software or copying instructors' contact sheets.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CoursePlan } from '../src/lib/core/types.ts';
import { request } from './retry.ts';
import { syllabi } from './yonsei-exams.ts';

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/** The OC template has a separate faculty and staff page, not part of the course overview. */
export function onlinePlan(section: string, teacher: string, text: string) {
	const code = section.split('-')[0], source = clean(text.replace(/\x01/g, ' '));
	// Both OC supplements abbreviate 글로벌리더십 as YC1853. The AI course lists its instructor in English.
	const label = code === 'YCI1853' && source.includes('글로벌리더십') ? 'YC1853' : code;
	const instructor = code === 'AIC2120' && teacher === '김선주' ? 'SeonJooKim' : teacher;
	if (!source.includes(label) || !source.replace(/\s/g, '').includes(instructor)) throw new Error('Unexpected Yonsei PDF section ' + section);
	const plan: CoursePlan = {};
	const goals = /수업\s*개요\s*(.*?)\s*2\.\s*학습\s*방법/.exec(source)?.[1];
	if (goals) {
		// A page break can put the previous column (staff details) inside the goals.
		const body = goals.split(/핵심역량|교과서\s*:|[ⅡⅢ]\.?\s*(?:교수자|조교) 정보/)[0];
		const [intro, purpose] = body.split(/수업\s*목표|학습\s*목표/);
		if (intro.trim()) plan.overview = intro.trim();
		if (purpose?.trim()) plan.objectives = purpose.trim();
	} else {
		const alternate = /1\.\s*학습 목표\s*(.*?)\s*2\. /.exec(source)?.[1]
			?? /5\.\s*수업목표 및 개요\s*(.*?)\s*6\. /.exec(source)?.[1];
		if (alternate) plan.objectives = alternate;
	}
	// The scoring table sometimes describes only the military or visiting students.
	// Take the explicit regular-student row, or a single common grading table.
	const regular = /재학생\s*:\s*100점\s*=\s*출석.*?기말고사\s*\(\d+\)/.exec(source)?.[0];
	const common = /평가 항목별 배점\s*(.*?)\s*평가 항목별 채점/.exec(source)?.[1];
	if (regular) plan.grading = regular;
	else if (common && common.length < 150 && !/군|포스텍|POSTECH|교류/i.test(common)) plan.grading = common;
	const book = /교과서:\s*(맨큐의 경제학.*?edition\))/.exec(source)?.[1];
	if (book) plan.textbooks = book;
	if (!(plan.overview || plan.objectives) || /@|https?:|비밀번호|\d{3,4}-\d{4}/.test(JSON.stringify(plan))) {
		throw new Error('Check the Yonsei plan for ' + section);
	}
	return plan;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [folder = 'node_modules/.cache/yonsei/plans'] = process.argv.slice(2);
	mkdirSync(folder, { recursive: true });
	const plans: Record<string, Record<string, CoursePlan>> = {};
	for (const [term, { file, pages }] of Object.entries(syllabi)) {
		const pdf = join(folder, file + '.pdf');
		if (!existsSync(pdf)) {
			const response = await request('Yonsei OC ' + term, 'https://www.yonsei.ac.kr/bbs/sc/58/' + file + '/download.do');
			writeFileSync(pdf, new Uint8Array(await response.arrayBuffer()));
		}
		const text: string[] = JSON.parse(execFileSync('python', ['-c',
			'import sys,json,pymupdf; print(json.dumps([p.get_text() for p in pymupdf.open(sys.argv[1])]))', pdf], { encoding: 'utf8' }));
		plans[term] = {};
		for (const [section, [teacher, first]] of Object.entries(pages)) {
			const block = text.slice(first - 1, first + 3).join('\n');
			plans[term][section] = onlinePlan(section, teacher, block);
		}
		console.log(term, Object.keys(plans[term]).length, 'Yonsei OC plans');
	}
	writeFileSync('crawler/yonsei-plans.json', JSON.stringify(plans, null, '\t') + '\n');
}
