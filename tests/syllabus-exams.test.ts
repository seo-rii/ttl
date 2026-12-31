import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { applySyllabi, syllabusExams } from '../crawler/syllabus-exams.ts';
import type { Catalog, Lecture } from '../src/lib/core/types.ts';

const lecture: Lecture = { code: 'PHYS101', group: '01', kcode: '14437', title: 'Physics', time: [], credit: 3 };
const head = '<h3>2026년도 1학기 Physics (PHYS101-01) 강의계획서</h3>';
const exam = (text: string) => syllabusExams('postech', '2026_1', lecture, head + text);

test('extracts a named sitting, preserving the actual date, time and stated room', () => {
	assert.deepEqual(exam('중간시험 4/14 18:00~21:00<br/>Final exam (June 10, Wednesday, 11:00–14:00 @LG105)'), {
		midterm: [{ on: '2026-04-14', date: 1, sh: 18, sm: 0, eh: 21, em: 0 }],
		final: [{ on: '2026-06-10', date: 2, sh: 11, sm: 0, eh: 14, em: 0, room: 'LG105' }]
	});
	const ko = exam('중간고사 4월 14일 화요일 오후 6시반부터 7시반까지');
	assert.equal(ko?.midterm?.[0].sm, 30);
	assert.equal(ko?.midterm?.[0].eh, 19);
});

test('a Konkuk weekly date range is distinct from a dated exam in an adjacent cell', () => {
	const html = '<h1>2026년 2학기 강의계획서</h1><th>과목번호</th><td>0134</td><tr><td>10/19 ~ 10/25</td>\n' +
		'<td>중간고사</td>\n<td>주관식 문제풀이 필기시험, 10.21.(수) 3:00-4:00 pm</td></tr>';
	const lookup = (group: string) => syllabusExams('konkuk', '2026_3', { ...lecture, group }, html);
	assert.deepEqual(lookup('0134')?.midterm, [{ on: '2026-10-21', date: 2, sh: 15, sm: 0, eh: 16, em: 0 }]);
	assert.equal(lookup('0135'), undefined);
});

test('stale, tentative, ambiguous and non-exam times stay unknown', () => {
	for (const text of [
		'중간고사 4/13-17 18:00~21:00', '기말고사 6월 9일 오후 3시', '중간고사 2025년 4월 14일 18:00-21:00',
		'중간고사 4월 14일 오전 10시~11시 또는 오후 3시~4시', '기말시험 6/9(수) 13:00-14:00',
		'Midterm exam April 15 Wednesday 14:00-17:00 (Tentative)', 'Final presentation 6/10 18:00-20:00',
		'Midterm April 13 15:00-16:00<br>Midterm April 14 16:00-17:00', 'Final 12/14 14:00-16:00',
		'<script>Midterm Apr 13 12:00-13:00</script>', 'Final Jun 12 15:00-13:30'
	]) assert.equal(exam(text), undefined, text);
	assert.equal(syllabusExams('postech', '2026_1', { ...lecture, group: '02' }, head + 'Final 6/9 13:00-14:00'), undefined);
});

test('a normal import reapplies reviewed times by section and preserves published overrides', () => {
	const stored: Catalog = JSON.parse(readFileSync('static/postech/ko/result_2026_1.json', 'utf8'));
	const make = (items: Lecture[]) => ({ data: items, version: 1, deptMap: {} });
	const ko = make([{ ...lecture }, { ...lecture, kcode: '0' }]);
	const en = make([{ ...lecture, group: '02' }, { ...lecture, examTimes: { final: null } }]);
	applySyllabi('postech', '2026_1', { ko, en });
	assert.deepEqual(ko.data[0].examTimes, stored.data.find((l) => l.kcode === lecture.kcode)?.examTimes);
	assert.equal(en.data[1].examTimes?.midterm?.[0].on, '2026-04-14');
	assert.equal(en.data[1].examTimes?.final, null);
	assert.equal(ko.data[1].examTimes, undefined);
	assert.equal(en.data[0].examTimes, undefined);
});
