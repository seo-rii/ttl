import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ewhaPlan } from '../crawler/ewha-plans.ts';
import { descriptionsFromPage, snuPlan } from '../crawler/snu-plans.ts';
import { sogangPdf } from '../crawler/sogang-plans.ts';
import { onlinePlan } from '../crawler/yonsei-plans.ts';
import type { Catalog } from '../src/lib/core/types.ts';

test('LikeSNU distinguishes the course introduction from semester and instructor-specific material', () => {
	const description = '<h4>수학 2</h4><em>강의 소개</em><div class="detail-value"><p>이 과목은 &lt;수학 1&gt;의 연속 과목이다.</p>';
	const html = '<div id="knowledge">' + description +
		'<a onclick="cfn_goToCourseDetail(\'F31.110\');"><strong>미적분학 2</strong><span>수리과학부</span>' +
		'<p>교양 / 학사</p><span>여러 변수의 미분과 적분에 대하여 배운다.</span></a>';
	assert.deepEqual(descriptionsFromPage('F31.105', html), {
		'F31.105': ['수학 2', '이 과목은 <수학 1>의 연속 과목이다.'],
		'F31.110': ['미적분학 2', '여러 변수의 미분과 적분에 대하여 배운다.']
	});
	assert.deepEqual(descriptionsFromPage('F31.105', '<div id="knowledge">' + description.replace('연속', '\uFFFD')), {});
	assert.equal(snuPlan('2026_3', 'F31.105', '001', '수학 2', '홍진')?.weeks?.length, 16);
	assert.equal(snuPlan('2026_3', 'F31.105', '028', '수학 2', '김영득')?.grading, undefined);
	assert.equal(snuPlan('2027_1', 'F31.105', '001', '수학 2', '홍진')?.scope, 'course');
	assert.equal(snuPlan('2026_3', 'F31.105', '001', '다른 강의', '홍진'), undefined);
});

test('EUREKA extracts teaching fields only, with no lecturer details or viewer controls', () => {
	const body = '연락처 lecturer@example.org\n1. 교과목 개요 Course Description\n문장 구조를 배운다.\n2. 선수학습사항\n없음\n' +
		'4. 교과목표 Course Objectives\n논증 능력을 기른다.\n/ 4\n100%';
	assert.deepEqual(ewhaPlan(body), { overview: '문장 구조를 배운다.', objectives: '논증 능력을 기른다.' });
	assert.equal(ewhaPlan(body.replace('문장', 'https://example.org 문장')), undefined);
});

test('PDF reports reject a wrong semester, course or teacher and exclude military-only grading', () => {
	const sap = 'Semester Fall 2026 Course Number AAS1001 Course Overview Study Asia. Course Format Discussion';
	assert.equal(sogangPdf(sap, '2026_3', 'AAS1001')?.overview, 'Study Asia.');
	assert.equal(sogangPdf(sap, '2026_1', 'AAS1001'), undefined);
	assert.equal(sogangPdf(sap, '2026_3', 'AAS1002'), undefined);
	const oc = 'ECO1104-GD 박정재 수업개요 경제학의 원리를 배운다. 수업목표 경제 지표를 해석한다. 핵심역량 2. 학습방법 ' +
		'평가 항목별 배점 군 휴학생 과제 100% 평가 항목별 채점';
	const plan = onlinePlan('ECO1104-01-00', '박정재', oc);
	assert.deepEqual(plan, { overview: '경제학의 원리를 배운다.', objectives: '경제 지표를 해석한다.' });
	assert.throws(() => onlinePlan('ECO1104-01-00', '다른 교수', oc));
});

test('published section plans match by identity across languages and contain no contact details', () => {
	const cases: [string, string, number][] = [
		['ewha', '2026_1', 14], ['ewha', '2026_3', 15], ['sogang', '2026_3', 4],
		['yonsei', '2026_1', 12], ['yonsei', '2026_3', 7], ['snu', '2026_3', 192]
	];
	for (const [school, term, expected] of cases) {
		const load = (language: string) => {
			const catalog: Catalog = JSON.parse(readFileSync('static/' + school + '/' + language + '/result_' + term + '.json', 'utf8'));
			return new Map(catalog.data.filter((l) => l.plan).map((l) => [l.code + '-' + l.group, l.plan!]));
		};
		const ko = load('ko');
		assert.deepEqual(load('en'), ko);
		assert.ok([...ko.values()].filter((plan) => !plan.scope).length >= expected);
		for (const plan of ko.values()) {
			assert.doesNotMatch(JSON.stringify(plan), /@|\uFFFD|https?:|비밀번호|\d{3,4}-\d{4}/i);
		}
	}
});
