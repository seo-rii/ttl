/** Public 강의계획안. Use the same section query and publication check as the
 * public viewer. Never store the staff identifier or the instructor record. */
import type { Lecture } from '../src/lib/core/types.ts';
import { parseTermKey } from '../src/lib/core/terms.ts';
import { syllabus, TERMS } from '../src/schools/korea/links.ts';
import { cleanPlan, plain, week, weights } from './plan-text.ts';
import { request } from './retry.ts';

type Section = {
	syy: string;
	smtDivcd: string;
	faclyGschDeptCd: string;
	sbjtnb: string;
	dvcno: string;
	estblDeprtCd: string;
};

interface Report {
	info: Section & Partial<Record<'profSylblCtnt' | 'lctreOutliDesc' | 'lrnGoalCtnt' | 'txtbkCtnt' |
		'gradeEvlMthdDesc' | 'detldEvlMthdDesc' | 'gradeEvlMthdNm', string>>;
	weeks?: (Section & { lessnWkOdr: number; lctreCtnt: string; remrk?: string })[];
	grades?: (Section & { evlItemCtnt: string; evlSco: number })[];
}

function matches(row: Section, lecture: Lecture, term: string) {
	const { year, term: part } = parseTermKey(term);
	return row && String(row.syy) === String(year) && row.smtDivcd === TERMS[part] && row.faclyGschDeptCd === '0136'
		&& row.sbjtnb === lecture.code && row.dvcno === lecture.group && row.estblDeprtCd === lecture.kcode;
}

export function koreaPlan(report: Report, lecture: Lecture, term: string) {
	const { info, weeks = [], grades = [] } = report;
	if (!matches(info, lecture, term)) return;
	const weight = weights(grades.filter((r) => matches(r, lecture, term)).map((row) => [plain(row.evlItemCtnt), row.evlSco]));
	const fields = cleanPlan({
		overview: info.lctreOutliDesc || info.profSylblCtnt,
		objectives: info.lrnGoalCtnt,
		textbooks: info.txtbkCtnt,
		grading: [weight, info.detldEvlMthdDesc, info.gradeEvlMthdDesc].filter(Boolean).join('\n'),
		weeks: weeks.filter((r) => matches(r, lecture, term)).map((r) => week(r.lessnWkOdr, plain(r.lctreCtnt), plain(r.remrk)))
	});
	if (!fields) return;
	if (info.gradeEvlMthdNm && fields.grading) fields.grading = plain(info.gradeEvlMthdNm) + '\n' + fields.grading;
	if (!fields.weeks && !fields.objectives && !fields.textbooks && !fields.grading && !info.lctreOutliDesc) fields.scope = 'course';
	return fields;
}

export async function koreaReport(lecture: Lecture, term: string) {
	const url = syllabus(lecture, [], { ...parseTermKey(term), locale: 'ko' });
	if (!url) return;
	const section = JSON.parse(atob(new URL(url).searchParams.get('params')!));
	const form = new URLSearchParams({ _menuId: 'MzMzODYzMjY=', _menuNm: '', _pgmId: 'MTg3NDA2' });
	for (const [k, v] of Object.entries({ ...section, profEmpno: '', regIgnoreYn: '0', locale: 'ko', sysUseUnitDivcd: 'A0136' })) {
		form.set('@d1#' + k, String(v));
	}
	form.set('@d#', '@d1#');
	form.set('@d1#', 'dmCond');
	form.set('@d1#tp', 'dm');
	const ask = async (action: string) => {
		const response = await request('KU syllabus', 'https://ams.korea.ac.kr/sch/sles/SleslcCtr/' + action + '.do', {
			method: 'POST', body: form, headers: { accept: 'application/json', referer: url }
		});
		return response.json();
	};
	const check = await ask('findLctreSyllaRegYnChkList');
	if (check.dsFdbckOpenValidYnList?.[0]?.validYn !== '1') return;
	const { dsSles361 } = await ask('findAllLctreSyllaRegPopList');
	const main = dsSles361?.[0] ?? dsSles361;
	if (!matches(main, lecture, term)) return;
	if (main.profEmpno) form.set('@d1#profEmpno', main.profEmpno);
	const { dsSles366: weeks, dsSles364: grades } = await ask('findAllLctreSyllaPopLrnPlanList');
	const { profSylblCtnt, lctreOutliDesc, lrnGoalCtnt, txtbkCtnt, gradeEvlMthdDesc, detldEvlMthdDesc, gradeEvlMthdNm } = main;
	const info = { ...section, profSylblCtnt, lctreOutliDesc, lrnGoalCtnt, txtbkCtnt, gradeEvlMthdDesc, detldEvlMthdDesc, gradeEvlMthdNm };
	return JSON.stringify({ info, weeks, grades });
}
