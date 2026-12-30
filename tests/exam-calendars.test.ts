import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { loadSchool, SCHOOLS } from '../src/schools/index.ts';
import {
	calendarDays, dateFor, enterExam, examColumns, examModes, examOf, noOwnExams,
	parseExams, sameExamTime, serializeExams, setPeriod, validDay, validPeriod, weekdayOf
} from '../src/lib/core/exams.ts';
import { overlaps } from '../src/lib/core/time.ts';
import type { Lecture, TimeSlot } from '../src/lib/core/types.ts';
import { busyExamDays, examDays, examPeriod, examSpan, examSummary, periodText } from '../src/lib/string/exams.ts';
import ko from '../src/lib/string/ko.ts';
import en from '../src/lib/string/en.ts';

test('each university has its own exam calendar and a local school mark', async () => {
	for (const id of SCHOOLS) {
		const school = await loadSchool(id);
		assert.equal(school.logo, '/logos/' + id + '.png');
		const image = readFileSync('static' + school.logo);
		assert.equal(image.toString('hex', 0, 8), '89504e470d0a1a0a');
		assert.ok(image.readUInt32BE(16) >= 32 && image.readUInt32BE(20) >= 32, id);
		for (const term of school.semesters.selectable) {
			const key = Number(term.at(-1));
			if (key === 1 || key === 3) {
				assert.deepEqual(examModes(key, school.exams[term]), ['midterm', 'final']);
				assert.ok(school.exams[term]?.source, id + ' ' + term);
			}
		}
		for (const [key, entry] of Object.entries(school.exams)) {
			assert.match(key, /^\d{4}_[1234]$/);
			assert.ok(['https:', 'http:'].includes(new URL(entry.source).protocol), id);
			for (const range of [entry.midterm, entry.final]) {
				if (!range) continue;
				assert.ok(validPeriod(range), id + ' ' + key);
				assert.ok(+range[0].slice(0, 4) === +key.slice(0, 4) || key.endsWith('_4'));
			}
			if (entry.midterm && entry.final) assert.ok(entry.midterm[1] < entry.final[0], id + ' ' + key);
		}
	}
});

test('a period starting on Tuesday ends the following Monday, including the weekend', async () => {
	const sogang = await loadSchool('sogang');
	const term = sogang.exams['2026_3'];
	const days = calendarDays(term.midterm);
	assert.deepEqual(examColumns(days, []).map((d) => d.date), [1, 2, 3, 4, 5, 6, 0]);
	assert.equal(dateFor(days, 0), '2026-10-26');
	assert.equal(dateFor(days, 6), '2026-10-25');
	assert.equal(examPeriod(ko, 'ko', '2026_3', 'midterm', sogang.exams), '중간고사 10월 20일~26일');
	assert.equal(examSpan(ko, 'ko', '2026_3', 'midterm', [0, 2], sogang.exams), '10월 21일~26일');
	assert.equal(examDays('ko', '2026_3', 'midterm', sogang.exams).length, 7);
	assert.equal(periodText(ko, 'ko', 'midterm', term.midterm), '중간고사 10월 20일~26일');
	assert.equal(periodText(en, 'en', 'final', ['2026-12-30', '2027-01-05']), 'Finals: Dec 30–Jan 5');
	assert.equal(periodText(ko, 'ko', 'final', ['2027-01-14', '2027-01-14']), '기말고사 1월 14일');
	assert.deepEqual(examModes(4, sogang.exams['2026_4']), ['final']);
	assert.deepEqual(examModes(2), []);
	assert.equal(periodText(ko, 'ko', 'midterm', (await loadSchool('snu')).exams['2026_3'].midterm), '');
});

const time = (on: string): TimeSlot => ({ date: weekdayOf(on), on, sh: 10, sm: 0, eh: 11, em: 0 });
const first = time('2026-12-05'), second = time('2026-12-12');
const lecture: Lecture = { code: 'A', group: '1', title: 'Statistics', credit: 3, time: [], examTimes: { final: [first] } };

test('linked midterm and final times share a weekday and hours across different dates', () => {
	assert.equal(sameExamTime(first, second), true);
	assert.equal(sameExamTime(first, { ...second, on: undefined }), true);
	assert.equal(sameExamTime(first, { ...second, em: 5 }), false);
	assert.equal(sameExamTime(first, time('2026-12-11')), false);
	assert.equal(sameExamTime(null, undefined), false);
	assert.equal(sameExamTime(null, null), true);
});

test('editing one of two published sittings preserves the other through save and restore', () => {
	const split = { ...lecture, examTimes: { final: [first, second] } };
	const edited = { ...second, sh: 9 };
	const own = enterExam(noOwnExams(), split, ['final'], edited, 1);
	const saved = parseExams(JSON.parse(JSON.stringify(serializeExams(own))));
	assert.deepEqual(examOf(split, 'final', saved), [first, edited]);
	assert.deepEqual(examOf(split, 'final', enterExam(saved, split, ['final'], undefined)), [first, second]);
});

test('two Saturday exams a week apart have separate columns and no conflict', () => {
	const days = calendarDays([first.on!, second.on!]);
	assert.equal(dateFor(days, 5), undefined);
	assert.deepEqual(examColumns(days, [second, first]).map((d) => d.on), [first.on, second.on]);
	assert.deepEqual(examColumns(days.slice(1), [first]).map((d) => d.on), days);
	assert.equal(overlaps(first, second), false);
	assert.equal(overlaps(first, first), true);
	assert.equal(busyExamDays(ko, [second, first]), '');
	assert.equal(examSummary(ko, [second]), '12/12 토 10:00–11:00');
});

test('personal dates and times restore independently of published finals', () => {
	const start = setPeriod(noOwnExams(), 'midterm', ['2026-10-18', '2026-10-22']);
	assert.deepEqual(examOf(lecture, 'midterm', start), []);
	assert.deepEqual(examOf(lecture, 'final', start), [first]);
	const edit = enterExam(start, lecture, ['final'], second);
	const saved = parseExams(JSON.parse(JSON.stringify(serializeExams(edit))));
	assert.deepEqual(saved, edit);
	assert.deepEqual(examOf(lecture, 'final', saved), [second]);
	const reset = setPeriod(enterExam(saved, lecture, ['final'], undefined), 'midterm');
	assert.deepEqual(examOf(lecture, 'final', reset), [first]);
	assert.equal(reset.periods?.midterm, undefined);
	assert.equal(validDay('2026-02-29'), false);
	assert.equal(validDay('2028-02-29'), true);
	assert.equal(validPeriod(['2026-06-20', '2026-06-10']), false);
	assert.equal(validPeriod(['2026-06-01', '2026-07-02']), false);
	assert.equal(parseExams({ final: { wrongDay: { ...first, date: 0 } } }).final.size, 0);
});
