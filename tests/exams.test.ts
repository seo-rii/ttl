import assert from 'node:assert/strict';
import test from 'node:test';
import {EXAM_BANDS, enterExam, examDate, examOf, hasExams, noOwnExams, parseExams, serializeExams} from '../src/lib/core/exams.ts';
import {conflictsWith, formatRange, hasOverlap} from '../src/lib/core/time.ts';
import type {Lecture, TimeSlot} from '../src/lib/core/types.ts';
import {busyExamDays, examDay, examDays, examLine, examPeriod, examSpan, examSummary} from '../src/lib/string/exams.ts';
import en from '../src/lib/string/en.ts';
import ko from '../src/lib/string/ko.ts';

const slot = (date: number, sh: number, sm: number, eh: number, em: number): TimeSlot => ({date, sh, sm, eh, em});
const lecture: Lecture = {code: 'CS.30000', group: '', dept: 9945, title: '알고리즘 개론', credit: 3, time: [slot(1, 10, 30, 12, 0)], exam: [slot(3, 9, 0, 11, 45)]};
const pending: Lecture = {...lecture, code: 'HSS.10001', exam: undefined};

test('only spring and fall have exams', () => {
    assert.deepEqual([1, 2, 3, 4].map(hasExams), [true, false, true, false]);
});

test('dates come from the announced exam weeks, which start on a Monday', () => {
    for (const term of ['2026_1', '2026_3', '2027_1', '2027_3']) {
        for (const exam of ['midterm', 'final'] as const) assert.equal(examDate(term, exam, 0)?.getUTCDay(), 1, `${term} ${exam}`);
    }
    assert.equal(examDate('2026_3', 'midterm', 3)?.toISOString().slice(0, 10), '2026-10-22');
    assert.equal(examDate('2026_3', 'final', 4)?.toISOString().slice(0, 10), '2026-12-18');
    assert.equal(examDate('2026_3', 'final', 5), null, 'the week ends on Friday');
    assert.equal(examDate('2030_1', 'midterm', 0), null);
});

test('the catalog time stands for both exams until the user enters another one', () => {
    let own = noOwnExams();
    assert.deepEqual(examOf(lecture, 'midterm', own), lecture.exam);
    assert.deepEqual(examOf(lecture, 'final', own), lecture.exam);
    assert.deepEqual(examOf(pending, 'final', own), []);

    const before = own;
    own = enterExam(own, lecture, ['final'], slot(4, 19, 0, 21, 45));
    assert.deepEqual(examOf(lecture, 'final', own), [slot(4, 19, 0, 21, 45)]);
    assert.deepEqual(examOf(lecture, 'midterm', own), lecture.exam);
    assert.deepEqual(before, noOwnExams(), 'enterExam must not mutate');

    own = enterExam(own, lecture, ['midterm', 'final'], null);
    assert.equal(examOf(lecture, 'midterm', own), null);
    assert.equal(examOf(lecture, 'final', own), null);
    assert.deepEqual(examOf({...lecture, group: 'B'}, 'final', own), lecture.exam, 'another section is another course');

    own = enterExam(own, lecture, ['midterm', 'final'], undefined);
    assert.deepEqual(own, noOwnExams());
});

test('entered times survive saving, and anything broken is dropped', () => {
    const own = enterExam(enterExam(noOwnExams(), lecture, ['midterm'], slot(0, 13, 0, 15, 45)), pending, ['final'], null);
    assert.deepEqual(parseExams(JSON.parse(JSON.stringify(serializeExams(own)))), own);
    for (const saved of [null, undefined, 3, 'x', [], {midterm: 1, final: 'x'}, {midterm: null}]) assert.deepEqual(parseExams(saved), noOwnExams());
    const parsed = parseExams({
        midterm: {ok: slot(0, 9, 0, 11, 45), none: null, day: slot(7, 9, 0, 10, 0), reversed: slot(0, 12, 0, 9, 0), text: '9:00', list: [], missing: {date: 0}},
        other: {ok: null}
    });
    assert.deepEqual([...parsed.midterm.keys()], ['ok', 'none']);
    assert.equal(parsed.final.size, 0);
});

test('exams at overlapping times are found by their own times', () => {
    const timesOf = (item: Lecture) => item.exam ?? [];
    const same: Lecture = {...lecture, code: 'A', time: [], exam: [slot(3, 10, 30, 12, 0)]};
    const next: Lecture = {...lecture, code: 'B', time: [], exam: [slot(3, 11, 45, 13, 0)]};
    assert.deepEqual(conflictsWith(lecture, [lecture, same, next, pending], timesOf), [same]);
    assert.equal(hasOverlap([lecture, next].map((item) => ({time: timesOf(item)}))), false);
});

test('the usual hours are those of the catalogs', () => {
    assert.deepEqual(
        EXAM_BANDS.map(([from, to]) => formatRange(slot(0, from / 60, 0, Math.floor(to / 60), to % 60))),
        ['9:00–11:45', '13:00–15:45', '16:00–18:45', '19:00–21:45']
    );
});

test('exam days read naturally, with dates only where they are known', () => {
    assert.deepEqual(examDays('ko', '2026_3', 'midterm'), ['19일', '20일', '21일', '22일', '23일']);
    assert.deepEqual(examDays('en', '2030_1', 'midterm'), []);
    assert.equal(examDay('ko', '2026_3', 'midterm', 0), '10월 19일 월요일');
    assert.equal(examDay('en', '2026_3', 'midterm', 0), 'Mon, Oct 19');
    assert.equal(examDay('ko', '2030_1', 'midterm', 5), '토요일');
    assert.equal(examSpan(ko, 'ko', '2026_3', 'midterm', [3, 0, 3]), '10월 19일~22일');
    assert.equal(examSpan(ko, 'ko', '2026_3', 'midterm', [2]), '10월 21일 수요일');
    assert.equal(examSpan(ko, 'ko', '2030_1', 'midterm', [0, 3]), '월요일~목요일');
    assert.equal(examSpan(en, 'en', '2026_3', 'midterm', [0, 3]), 'Oct 19–22');
    assert.equal(examSpan(en, 'en', '2030_1', 'midterm', [0, 3]), 'Mon–Thu');
    assert.equal(examPeriod(ko, 'ko', '2026_3', 'midterm'), '중간고사 10월 19일~23일');
    assert.equal(examPeriod(en, 'en', '2026_3', 'final'), 'Finals: Dec 14–18');
    assert.equal(examPeriod(ko, 'ko', '2030_1', 'final'), '');
});

test('days with two or more exams are named', () => {
    const on = (...days: number[]) => days.map((day, i) => slot(day, 9 + i, 0, 10 + i, 0));
    assert.equal(busyExamDays(ko, on(0, 1, 3)), '');
    assert.equal(busyExamDays(ko, on(3, 3, 1)), '목요일 2개');
    assert.equal(busyExamDays(ko, on(0, 0, 3, 3)), '월·목 2개씩');
    assert.equal(busyExamDays(ko, on(0, 0, 3, 3, 3)), '월요일 2개, 목요일 3개');
    assert.equal(busyExamDays(en, on(0, 0, 3, 3)), '2 each on Mon·Thu');
});

test('a course says when its exam is, that it is not known yet or that there is none', () => {
    assert.equal(examSummary(ko, lecture.exam!), '목 9:00–11:45');
    assert.equal(examSummary(ko, []), '시간 미정');
    assert.equal(examSummary(ko, null), '시험 없음');
    assert.equal(examLine(ko, lecture.exam!), '시험 목 9:00–11:45');
    assert.equal(examLine(ko, []), '시험 시간 미정');
    assert.equal(examLine(ko, null), '시험 없음');
});
