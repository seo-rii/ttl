import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { applyExamRows } from '../crawler/pusan-exams.ts';
import type { Catalog, Lecture } from '../src/lib/core/types.ts';

test('Pusan exam reader checks department, professor and group, including combined rooms', () => {
	const lecture: Lecture = { code: 'DM3000644', group: '001', title: '원자로이론', prof: ['김교수'], time: [], credit: 3 };
	const data = [lecture, { ...lecture, group: '002' }, { ...lecture, code: 'PE3000644' }, { ...lecture, group: '003', prof: ['최교수'] }];
	const rows = [
		['날짜', '서힘시간', '교과목명', '분반', '강의실', '담당교수'],
		['12.15(화)', '09:00-10:15', '원자로 이론', '1+002+003', 'B106', '김교수']
	];
	assert.equal(applyExamRows(rows, data, '2026', 'final', 'https://me.pusan.ac.kr/'), 2);
	assert.equal(data[0].examTimes?.final?.[0].room, 'B106');
	assert.deepEqual(data[0].examTimes, data[1].examTimes);
	assert.equal(data[2].examTimes, undefined);
	assert.equal(data[3].examTimes, undefined);
	assert.throws(() => applyExamRows(rows, data, '2025', 'final', 'https://me.pusan.ac.kr/'));
});

test('Mechanical Engineering exam rooms and times in the PNU workbook are the same in both catalogs', () => {
	const read = (lang: string): Catalog => JSON.parse(readFileSync('static/pusan/' + lang + '/result_2026_3.json', 'utf8'));
	const ko = read('ko'), en = read('en');
	for (const [i, course] of ko.data.entries()) {
		assert.deepEqual(course.examTimes, en.data[i].examTimes);
		assert.deepEqual(course.examSources, en.data[i].examSources);
	}
	const at = (code: string, group: string) => ko.data.find((c) => c.code === code && c.group === group)!;
	assert.deepEqual(at('DM2300834', '002').examTimes?.midterm, [
		{ on: '2026-10-19', date: 0, sh: 8, sm: 50, eh: 10, em: 20, room: '401' }
	]);
	assert.equal(at('DM2300834', '003').examTimes?.midterm?.[0].room, '114');
	assert.equal(at('DM1600592', '004').examTimes?.final?.[0].room, 'B106(지하국제회의장)');
	assert.equal(at('PE3000644', '001').examTimes, undefined);
	assert.equal(at('DM3000644', '001').examTimes?.final?.[0].room, '409');
	assert.match(at('DM3000644', '001').examSources?.midterm ?? '', /seq=5169$/);
	assert.match(at('DM3000644', '001').examSources?.final ?? '', /seq=5249$/);
});
