import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { addExams } from '../crawler/yonsei-exams.ts';
import { calendarDays, examColumns, publishedExam } from '../src/lib/core/exams.ts';
import { classPeriods } from '../src/lib/core/time.ts';
import type { Catalog, Lecture } from '../src/lib/core/types.ts';
import school from '../src/schools/yonsei/index.ts';

const read = (term: string, locale = 'ko'): Catalog =>
	JSON.parse(readFileSync(`static/yonsei/${locale}/result_${term}.json`, 'utf8'));

test('Yonsei keeps early exams alongside the regular Tuesday to Monday period', () => {
	const spring = read('2026_1').data;
	const love = spring.find(({ code }) => code === 'YCG1854')!;
	const emotions = spring.find(({ code }) => code === 'YCG1804')!;
	assert.deepEqual(publishedExam(love, 'midterm'), [{ on: '2026-04-21', date: 1, sh: 18, sm: 0, eh: 20, em: 0 }]);
	assert.deepEqual(publishedExam(emotions, 'midterm'), []);
	const days = calendarDays(school.exams['2026_1'].final);
	const times = [love, emotions].flatMap((lecture) => publishedExam(lecture, 'final')!);
	assert.deepEqual(examColumns(days, times).map(({ on }) => on), [
		'2026-06-09', '2026-06-10', '2026-06-16', '2026-06-17', '2026-06-18',
		'2026-06-19', '2026-06-20', '2026-06-21', '2026-06-22'
	]);
	const fall = read('2026_3', 'en').data.find(({ code }) => code === 'YCG1804')!;
	assert.deepEqual(publishedExam(fall, 'final'), [{ on: '2026-12-10', date: 3, sh: 19, sm: 0, eh: 21, em: 0 }]);
});

test('the published exam belongs to a specific term, teacher and section', () => {
	const base: Lecture = { code: 'YCG1854', group: '01-00', title: '사랑과결혼', prof: ['김영훈'], dept: 30112, time: [], credit: 3 };
	const others = [{ ...base, group: 'GD-00' }, { ...base, prof: [] }];
	addExams('2026_1', others);
	addExams('2026_3', [base]);
	for (const lecture of [base, ...others]) assert.equal(lecture.examTimes, undefined);
	base.examTimes = { midterm: null };
	addExams('2026_1', [base]);
	assert.equal(base.examTimes.midterm, null);
	assert.equal(base.examTimes.final?.[0].on, '2026-06-09');
});

test('Yonsei course filters cover both languages, GE areas and early and late periods', () => {
	for (const term of school.semesters.selectable) {
		for (const locale of ['ko', 'en'] as const) {
			const kinds = new Set(read(term, locale).data.map(({ type }) => type!));
			for (const kind of kinds) {
				assert.equal(school.types[locale].filter((t) => school.isType!(kind, t)).length, 1, kind);
			}
		}
	}
	const periods = classPeriods(read('2026_1').data, 1, school.periods);
	assert.deepEqual(periods.slice(0, 2), [[420, 480], [480, 540]]);
	assert.deepEqual(periods.at(-1), [1380, 1430]);
});
