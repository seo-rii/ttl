import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { readSvg } from '../crawler/gist-plans.ts';
import { reportCells, pusanPlan } from '../crawler/pusan-plans.ts';
import { unistPlan } from '../crawler/unist-plans.ts';
import { sectionPlans } from '../crawler/dongguk.ts';
import { addCourseOutlines, economicsCourses } from '../crawler/uos.ts';
import { PlanReports } from '../crawler/plan-reports.ts';
import type { Catalog } from '../src/lib/core/types.ts';

test('CLIP reports reject other sections and ignore contacts', () => {
	const view = ['교과목번호', 'OM123', '분반', '001', '이메일', 'ignored@example.org', '강의개요', '수업 내용', '평가방법', '출석 10%'];
	const cells = reportCells(Buffer.from(JSON.stringify({ pageList: view.map((s) => {
		const label = encodeURIComponent(s);
		return { a: [label, label, 1, 0, 0, 0, 10].join(',') };
	}) })).toString('base64'));
	assert.deepEqual(pusanPlan(cells, 'OM123', '001'), { overview: '수업 내용', grading: '출석 10%' });
	assert.equal(pusanPlan(cells, 'OM123', '002'), undefined);
	const svg = '<text>Course No.AI2000-01Hrs:4Course OutlineBasics</text><text>PrerequisiteGradingQuiz 10%Etcetera</text>' +
		'<text>Weekly Course ScheduleWeekDescriptionRemarks*On-line/Off-line1st IntroOff-line2nd StudyOff-line</text>';
	assert.deepEqual(readSvg(svg, 'AI2000-01'), { overview: 'Basics', grading: 'Quiz 10%', weeks: ['1st · Intro', '2nd · Study'] });
	assert.equal(readSvg(svg, 'AI2000-02'), undefined);
});

test('UNIST uses written grading remarks instead of inferring empty columns', () => {
	const printed = 'Syllabus (2nd Semester, 2026)Course CodeABC10101Course TitleDemo' +
		'Instructor InformationOfficeTel.ignored@example.orgCourse Objectives & DescriptionIntroduction to research.' +
		'GradingAttendance (%)Midterm Exam (%)30.070.0RemarksTerm paper 70%Weekly Schedule';
	assert.deepEqual(unistPlan(printed, 'ABC10101'), { overview: 'Introduction to research.', grading: 'Term paper 70%' });
	assert.equal(unistPlan(printed, 'ABC10102'), undefined);
});

test('Dongguk keeps both outlines, checking the total of the assessment rates', () => {
	const source = { SBJ_KOR_EXPLN_DSC: '과목 소개', SBJ_ENG_EXPLN_DSC: 'Description', FNL_EVAL_RATE: 70 };
	assert.deepEqual(sectionPlans(source)?.en, { overview: 'Description', scope: 'course' });
	const plans = sectionPlans({ ...source, MID_EVAL_RATE: 30 });
	assert.deepEqual(plans?.ko, { overview: '과목 소개', grading: '중간 30%, 기말 70%' });
	assert.deepEqual(plans?.en, { overview: 'Description', grading: 'Midterm 30%, Final 70%' });
});

test('UOS course-level descriptions require both the code and the title', () => {
	const courses = economicsCourses('<li class="sl-course-item"><span class="sl-course-item__name">경제 원론</span>' +
		'<span class="sl-course-item__code">(28101)</span><p class="sl-course-item__content">기초 개념</p></li>');
	const book: Catalog = { data: ['경제원론', '경제학'].map((title) => ({ title, code: '28101', time: [], credit: 3 })), version: 1, deptMap: {} };
	addCourseOutlines(book, courses);
	assert.deepEqual(book.data.map((l) => l.plan), [{ scope: 'course', overview: '기초 개념' }, undefined]);
});

test('published plans are in both languages and exclude contacts', () => {
	for (const school of ['gist', 'pusan', 'unist', 'dongguk', 'uos']) {
		const catalogs: Catalog[] = ['ko', 'en'].map((lang) =>
			JSON.parse(readFileSync('static/' + school + '/' + lang + '/result_2026_3.json', 'utf8')));
		const sections = catalogs.map(({ data }) => data.filter((v) => v.plan).map((v) => {
			assert.doesNotMatch(JSON.stringify(v.plan), /@|https?:\/\/|비밀번호|passcode/i);
			return v.code + '-' + v.group;
		}));
		assert.ok(sections[0].length, school);
		assert.deepEqual(sections[0], sections[1]);
	}
});

test('saved reports resume by term and section and reject a changed title', () => {
	const folder = mkdtempSync(join(tmpdir(), 'ttl-plans-'));
	try {
		const make = (title: string): Catalog => ({
			data: [{ code: 'ABC123', group: '01', title, time: [], credit: 3 }], deptMap: {}, version: 1
		});
		const ko = make('고전역학'), en = make('Classical Mechanics');
		const report = { grading: 'Final 60%, labs 40%' };
		new PlanReports('gist', '2040_1', folder).save('ABC123-01', '고전역학', report);
		new PlanReports('gist', '2040_3', folder).apply({ ko, en });
		assert.equal(ko.data[0].plan, undefined);
		const cache = new PlanReports('gist', '2040_1', folder);
		assert.equal(cache.take('ABC123-01', '고전역학'), false);
		cache.apply({ ko: make('양자역학'), en });
		assert.equal(en.data[0].plan, undefined);
		cache.apply({ ko, en });
		assert.deepEqual(ko.data[0].plan, report);
		assert.deepEqual(en.data[0].plan, report);
	} finally {
		rmSync(folder, { recursive: true });
	}
});
