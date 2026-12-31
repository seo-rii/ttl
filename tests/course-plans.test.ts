import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { inhaPlan } from '../crawler/inha-plans.ts';
import { koreaPlan } from '../crawler/korea-plans.ts';
import { cleanPlan, htmlPlan, plain } from '../crawler/plan-text.ts';
import { applyOutlines } from '../crawler/sejong.ts';
import { extractExams } from '../crawler/syllabus-exams.ts';
import type { Catalog, Lecture } from '../src/lib/core/types.ts';
import { restoreLectures } from '../src/lib/core/lectures.ts';
import { Saved } from '../src/lib/state/storage.ts';

const lec: Lecture = { title: '컴퓨터 네트워크', code: 'CSE3212', group: '001', credit: 3, time: [] };
const term = '2026_3';
const load = (id: string, locale = 'ko'): Catalog => JSON.parse(readFileSync('static/' + id + '/' + locale + '/result_' + term + '.json', 'utf8'));

test('saved timetables restore the latest plan without copying it into local storage', () => {
	const storage = new Saved('inha');
	const course: Lecture = { ...lec, plan: { overview: 'first' } };
	for (const list of ['selected', 'favorites'] as const) {
		storage.write(term, list, [course]);
		const saved = storage.read(term, list);
		assert.equal(saved.length, 1);
		assert.equal('plan' in saved[0], false);
		const latest = { ...course, plan: { overview: 'changed' } };
		assert.deepEqual(restoreLectures(saved, [latest]).visible, [latest]);
	}
});

test('plans carry content, without markup, contact lines, corrupted text or empty fields', () => {
	assert.equal(plain('A &amp; B<br>010-1234-5678<br><b>Week 1</b><script>bad()</script>'), 'A & B\nWeek 1');
	assert.equal(cleanPlan({ overview: '없음', grading: '교수@example.com', weeks: ['\ufffd', '  '] }), undefined);
	assert.deepEqual(cleanPlan({ objectives: '강의 목표', weeks: ['1주차 안내', '수업 https://example.org'] }),
		{ objectives: '강의 목표', weeks: ['1주차 안내'] });
});

test('Inha distinguishes seasonal and regular XML and validates every weekly row', () => {
	const tags = '<YEARTERM>20262</YEARTERM><SEASON_YN>N</SEASON_YN><HAKSU_NO>CSE3212</HAKSU_NO><BUNBAN>001</BUNBAN>';
	const xml = '<MAIN>' + tags + '<SHARE_MID>25</SHARE_MID><SHARE_LAST>75</SHARE_LAST><OVERVIEW>기초</OVERVIEW></MAIN>'
		+ '<INFO>' + tags + '<WEEK>8</WEEK><THEME>중간고사</THEME><CONTENT>10월 22일(목) 18:30-19:30</CONTENT></INFO>'
		+ '<INFO>' + tags.replace('001', '002') + '<WEEK>10</WEEK><THEME>Other class</THEME></INFO>';
	const plan = inhaPlan(xml, lec, term);
	assert.deepEqual(plan?.weeks, ['8주차 · 중간고사 · 10월 22일(목) 18:30-19:30']);
	assert.equal(plan?.grading, '중간고사 25% · 기말고사 75%');
	assert.equal(extractExams(term, plan!.weeks!)?.midterm?.[0].on, '2026-10-22');
	assert.equal(inhaPlan(xml, lec, '2026_4'), undefined);
	assert.equal(inhaPlan(xml, { ...lec, group: '002' }, term), undefined);
	assert.equal(inhaPlan(xml, lec, '2025_3'), undefined);
});

test('Inha engineering reports need matching printed identifiers in addition to the viewer URL', () => {
	const syllabus = 'https://abeek.inha.ac.kr/ReportCurrinfo.aspx?yearterm=20262&haksu_no=CSE3212&bunban=001';
	const heading = '<input id="IContents_rptList_hdnYearTerm_0" value="20262" />';
	const html = heading + '<tr><th>교과목코드</th><td>CSE3212</td><th>분반</th><td>001</td></tr>'
		+ '<tr><th>강의개요</th><td>네트워크 기초</td></tr><tr><td>1</td><td>강의주제</td><td>OSI 모델</td></tr>';
	assert.deepEqual(inhaPlan(html, { ...lec, syllabus }, term), { overview: '네트워크 기초', weeks: ['1주차 · OSI 모델'] });
	assert.equal(inhaPlan(html.replace('001', '002'), { ...lec, syllabus }, term), undefined);
});

test('Korea matches the offering department, subject and section for grades and syllabus', () => {
	const section = { syy: '2026', smtDivcd: '2R', faclyGschDeptCd: '0136', sbjtnb: 'CSE3212', dvcno: '001', estblDeprtCd: '1234' };
	const report = { info: { ...section, lctreOutliDesc: '네트워크 개요' },
		grades: [{ ...section, evlItemCtnt: '중간시험', evlSco: 50 }, { ...section, dvcno: '003', evlItemCtnt: '기말', evlSco: 30 }],
		weeks: [{ ...section, lessnWkOdr: 1, lctreCtnt: '모델' }] };
	assert.deepEqual(koreaPlan(report, { ...lec, kcode: '1234' }, term),
		{ overview: '네트워크 개요', grading: '중간시험 50%', weeks: ['1주차 · 모델'] });
	assert.equal(koreaPlan(report, { ...lec, kcode: '1234' }, '2026_1'), undefined);
	assert.equal(koreaPlan(report, { ...lec, kcode: '1235' }, term), undefined);
});

test('course descriptions stay separate from assessments and do not cross academic years', () => {
	const ko = load('sejong'), en = load('sejong', 'en');
	const i = ko.data.findIndex((l) => l.title === '산업조직론');
	assert.notEqual(i, -1);
	const row = ko.data[i];
	assert.equal(row.plan?.scope, 'course');
	assert.match(row.plan!.overview!, /미시경제학/);
	assert.deepEqual(row.plan, en.data[i].plan);
	delete row.plan;
	applyOutlines('2027_3', { ko, en });
	assert.equal(row.plan, undefined);
	row.credit++;
	applyOutlines(term, { ko, en });
	assert.equal(row.plan, undefined);
});

test('Konkuk and POSTECH extract different table formats and preserve given sequence labels', () => {
	assert.deepEqual(htmlPlan('konkuk', '<h1>평가비율</h1><tr><th>항목</th><th>비중(%)</th></tr>'
		+ '<tr><td>중간고사비율</td><td>40</td><td>100</td></tr>'), { grading: '중간고사 40%' });
	assert.deepEqual(htmlPlan('postech', '<h4>3. 강의목표</h4><div class="textarea">개념 학습</div>'
		+ '<h4>8. 강의진도계획</h4><div class="textarea">Ch 1 Energy<br>Ch 2 Work</div>'),
		{ objectives: '개념 학습', weeks: ['Ch 1 Energy', 'Ch 2 Work'] });
});

test('bilingual catalogs show teaching data for the same section and exact exam time', () => {
	for (const [id, code, group, on] of [
		['korea', 'COMM104', '00', '2026-10-20'], ['inha', 'CSE3212', '001', '2026-10-21'],
		['konkuk', 'BBAB12001', '3152', '2026-10-20'], ['postech', 'MATH203', '02', '2026-10-26']
	]) {
		const read = (locale: string) => load(id, locale).data.find((x) => x.code === code && x.group === group)!;
		const ko = read('ko'), en = read('en');
		assert.ok(ko.plan?.grading && ko.plan.weeks?.length, id);
		assert.deepEqual(en.plan, ko.plan, id);
		assert.equal(ko.examTimes?.midterm?.[0].on, on, id);
		assert.deepEqual(ko.examTimes, en.examTimes, id);
	}
});

test('a dated Inha correction supersedes both stale week entries', () => {
	const row = load('inha').data.find((x) => x.code === 'CSE3212' && x.group === '001')!;
	assert.deepEqual(row.examTimes?.final?.[0], { on: '2026-12-09', date: 2, sh: 18, sm: 30, eh: 20, em: 0 });
	assert.match(row.plan!.grading!, /2026\.08\.21 수정/);
	assert.doesNotMatch(row.plan!.weeks!.join(' '), /10월 22일|12월 10일/);
});
