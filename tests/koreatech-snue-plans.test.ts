import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { applyCareerPlans, applyMoocPlans } from '../crawler/koreatech.ts';
import { skiPlan } from '../crawler/snue.ts';
import type { Catalog, Lecture } from '../src/lib/core/types.ts';

const lecture = (title: string, group = '01'): Lecture => ({ title, group, credit: 2, prof: ['교수'], time: [], where: null });

test('KOREATECH K-MOOC lessons stay in a matching title, instructor and group', () => {
	const notice = '2026학년도 1학기 K-MOOC 교과목별 수강 지정 강좌 안내';
	const sheet = [
		['번호', '교과목명', '분반', '담당교수'],
		[null, null, null, null, '분야', '강좌명', '소속', '교수명', '', '', '강좌개요'],
		[1, '교양K-MOOC 1', 1, '교수', '', '한국어', '', '', '', '', '첫 강좌'],
		[null, null, null, null, '', '통계학', '', '', '', '', '두 번째 강좌'],
		[2, '교양K-MOOC 1', 2, '다른교수', '', '한국사', '', '', '', '', '다른 강좌'],
		[3, '교양K-MOOC 1', 3, '교수', '', '폐강']
	];
	const lectures = ['01', '02', '03'].map((group) => lecture('교양K-MOOC1', group));
	assert.throws(() => applyMoocPlans(lectures, '2026_3', notice, sheet), /Unexpected/);
	applyMoocPlans(lectures, '2026_1', notice, sheet);
	assert.deepEqual(lectures.map((l) => l.plan), [{ overview: '[한국어] 첫 강좌\n\n[통계학] 두 번째 강좌' }, undefined, undefined]);
});

test('KOREATECH career notice requires matching semester, title and course number', () => {
	const html = '[취업전략] 2026학년도 2학기 <tr><td>취업전략 1</td><td>SHB900</td><td>공기업 취업전략 구축</td></tr> 성적부여: S/U(최종과제)';
	const data = [{ ...lecture('취업전략1'), code: 'SHB900' }, { ...lecture('취업전략2'), code: 'SHB900' }];
	assert.throws(() => applyCareerPlans(data, '2026_1', html), /Unexpected/);
	applyCareerPlans(data, '2026_3', html);
	assert.deepEqual(data[0].plan, { overview: '공기업 취업전략 구축', grading: 'S/U(최종과제)' });
	assert.equal(data[1].plan, undefined);
});

test('SNUE keeps the practical evaluation as a lesson, excluding non-teaching activities', () => {
	const paragraphs = ['담당교수: 체육교육과 교수', '수강생(26-1학기 스키의과학과공동체문화)', '스키 강의 세부 일정',
		...[1, 2, 3, 4].flatMap((n) => [n + '일차', '09:00-11:30', '11:30-12:00', '스키강습 및 평가', '중식 및 출발준비'])];
	assert.equal(skiPlan(paragraphs, lecture('초등스키지도론')), undefined);
	const plan = skiPlan(paragraphs, lecture('스키의 과학과 공동체문화'));
	assert.deepEqual(plan, { weeks: [1, 2, 3, 4].map((n) => n + '일차 · 09:00-11:30 스키강습 및 평가') });
});

test('SNUE and KOREATECH store the same plan for both languages and respect term boundaries', () => {
	for (const school of ['snue', 'koreatech']) {
		for (const term of ['2026_1', '2026_3']) {
			const plans = (locale: string) => {
				const catalog: Catalog = JSON.parse(readFileSync('static/' + school + '/' + locale + '/result_' + term + '.json', 'utf8'));
				return catalog.data.map((l) => l.plan);
			};
			const ko = plans('ko');
			assert.deepEqual(ko, plans('en'));
			if (school === 'snue') {
				assert.equal(ko.filter((plan) => plan?.weeks?.length === 4).length, term === '2026_1' ? 1 : 0);
			} else {
				assert.ok(ko.filter((plan) => plan?.overview && plan.grading).length >= 9);
			}
		}
	}
});
