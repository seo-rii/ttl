import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { courseDescriptions } from '../crawler/cnue.ts';
import { lookupDescription, readDescriptions } from '../crawler/jbu-plans.ts';
import type { Catalog } from '../src/lib/core/types.ts';

test('CNUE reads the correct cohort and delimits descriptions at section and subject boundaries', () => {
	const lines = [
		'2026 대학 교육 과정', '교과목 개요', '목차', '교과목 개요', '가. 교양과정',
		'◇ 영어실기 I(2학점)', '첫 번째 문장.', '다음 문장.', '나. 전공과정', '1) 심화',
		'◇ 한국사특강(3학점)_자율선택심화', '특강 개요.', '◇ 교육봉사활동(P/F제)', '봉사활동.',
		'◇ 과학사(2학점)', '개요 1', '◇ 과학사(2학점)', '개요 2'
	];
	assert.throws(() => courseDescriptions(lines, 2025), /year/);
	assert.deepEqual([...courseDescriptions(lines, 2026)], [
		['영어실기1/2', '첫 번째 문장. 다음 문장.'], ['한국사특강/3', '특강 개요.']
	]);
});

test('JBU matches a department and title, respecting credits and ambiguous names', () => {
	const html = '<title>교과목 개요 | 교육과정 : 자율설계학부</title><table>' +
		'<tr><th>전공 탐색<br>Major Search</th><td>3-3-0</td><td>자신에게 적합한 전공을 탐색하는 교과목</td></tr>' +
		'<tr><th>진로 지도</th><td>여러 진로 방향을 함께 탐구하는 수업</td></tr>' +
		'<tr><th>진로지도</th><td>산업별 사례를 중심으로 탐구하는 수업</td></tr></table>';
	assert.throws(() => readDescriptions(html, 'g30302'), /Unexpected/);
	const entries = readDescriptions(html, 'j10302');
	assert.deepEqual(lookupDescription(entries, '자율설계학부', '전공탐색', 3), {
		scope: 'course', overview: '자신에게 적합한 전공을 탐색하는 교과목'
	});
	assert.equal(lookupDescription(entries, '자율설계학부', '전공탐색', 1), undefined);
	assert.equal(lookupDescription(entries, '자유전공학부', '전공탐색', 3), undefined);
	assert.equal(lookupDescription(entries, '자율설계학부', '진로지도', 3), undefined);
});

test('JBU associates the second table row only with the preceding course', () => {
	const entries = readDescriptions(
		'<title>교과목개요 | 교육과정 : 호텔비즈니스전공</title>' +
		'<tr><td rowspan="2">경영학의 이해</td><td>기업경영에 필요한 분야별 경영방식을 학습한다.</td></tr>' +
		'<tr><td>출석 10%, 수시고사 50%, 기말고사 40%</td></tr>' +
		'<tr><td>호텔실무</td><td>서비스 산업 현장의 실무를 공부한다.</td></tr>', 'c60302');
	assert.equal(lookupDescription(entries, '호텔비즈니스전공', '경영학의이해', 3)?.grading, '출석 10%, 수시고사 50%, 기말고사 40%');
	assert.equal(lookupDescription(entries, '호텔비즈니스전공', '호텔실무', 3)?.grading, undefined);
});

test('published course descriptions are preserved in both catalog languages', () => {
	for (const school of ['cnue', 'jbu']) {
		for (const term of ['2026_1', '2026_3']) {
			const catalog = (locale: string): Catalog => JSON.parse(readFileSync('static/' + school + '/' + locale + '/result_' + term + '.json', 'utf8'));
			const ko = catalog('ko').data, en = catalog('en').data;
			const plans = ko.map((lecture) => lecture.plan);
			assert.deepEqual(plans, en.map((lecture) => lecture.plan));
			const published = plans.filter((plan) => plan?.scope === 'course');
			assert.ok(published.length > (school === 'cnue' ? 350 : 150));
			for (const plan of published) {
				assert.ok(plan?.overview);
				assert.doesNotMatch(plan.overview, /◇|<[^>]+>|@|010-\d{3,4}-\d{4}/);
			}
		}
	}
});
