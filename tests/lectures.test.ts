import assert from 'node:assert/strict';
import test from 'node:test';
import type {Lecture, LectureIdentity} from '../src/lib/core/types.ts';
import {commonCourses, lectureKey, resolveLectures, restoreLectures, sameLecture, toggleLecture, uniqueLectures} from '../src/lib/core/lectures.ts';

const lecture = {code: 'MAS.10001', old: 'MAS101', group: 'A', dept: 833, title: '미적분학 I', cap: 80};

test('a refreshed or translated course retains its identity', () => {
    const refreshed = {...lecture, title: 'Calculus I', cap: 100};
    assert.ok(sameLecture(lecture, refreshed));
    assert.equal(lectureKey(lecture), lectureKey(refreshed));
});

test('different sections and departments remain independently selectable', () => {
    const otherSection = {...lecture, group: 'B'};
    const otherDepartment = {...lecture, dept: 21245};
    assert.equal(sameLecture(lecture, otherSection), false);
    assert.equal(sameLecture(lecture, otherDepartment), false);
    assert.deepEqual(uniqueLectures([lecture, otherSection, otherDepartment]), [lecture, otherSection, otherDepartment]);
    assert.deepEqual(toggleLecture([lecture], otherSection), [lecture, otherSection]);
});

test('favorite, selected, and catalog copies render as one course with the first record preserved', () => {
    const favorite = {...lecture};
    const selected = {...lecture};
    assert.deepEqual(uniqueLectures([favorite, selected, lecture]), [favorite]);
});

test('supplemental catalog records do not replace the authoritative course', () => {
    const supplemental = {...lecture, cap: 0};
    assert.deepEqual(uniqueLectures([lecture, supplemental]), [lecture]);
});

test('clicking a new object for a selected course deselects it and clears existing duplicates', () => {
    const selected = [lecture, {...lecture}];
    assert.deepEqual(toggleLecture(selected, {...lecture}), []);
    assert.equal(selected.length, 2, 'toggle must not mutate the previous selection');
});

test('custom entries and records without a course code retain object identity', () => {
    const custom = {custom: true, title: 'Study'};
    const anotherCustom = {...custom};
    const unknown: LectureIdentity & {title: string} = {title: 'Unidentified'};
    assert.deepEqual(uniqueLectures([custom, anotherCustom, custom, unknown, {...unknown}]), [custom, anotherCustom, unknown, {...unknown}]);
    assert.deepEqual(toggleLecture([custom, anotherCustom], custom), [anotherCustom]);
});

test('restoring saved duplicates and old course codes selects the fresh catalog course once', () => {
    const saved = [{...lecture, cap: 0}, {code: 'MAS101', group: 'A'}, {...lecture}];
    const restored = resolveLectures(saved, [lecture]);
    assert.deepEqual(restored, [lecture]);
    assert.equal(restored[0], lecture);
});

test('saved department identity disambiguates courses while old shared links still resolve', () => {
    const first = {code: 'BIZ.94303', group: 'A', dept: 21245};
    const second = {...first, dept: 21246};
    assert.deepEqual(resolveLectures([{...second}], [first, second]), [second]);
    assert.deepEqual(resolveLectures([{code: first.code, group: 'A'}], [first, second]), [first]);
    assert.deepEqual(resolveLectures([{...second}], [first]), []);
});

test('restoring a selection keeps custom entries and drops unavailable catalog courses', () => {
    const custom = {custom: true, title: 'Study'};
    assert.deepEqual(resolveLectures([custom, {...lecture, code: 'missing'}], [lecture]), [custom]);
});

test('sections hidden in one locale survive edits and resolve in the other locale', () => {
    const math = {...lecture, credit: 3, time: []};
    const research = {code: 'EB.91100', group: 'A', dept: 22265};
    const saved = [{code: 'MAS101', group: 'A'}, research, {...research}];
    const {visible, hidden} = restoreLectures(saved, [math]);
    assert.deepEqual(visible, [math]);
    assert.deepEqual(hidden, [research]);
    const edited = toggleLecture(visible, math);
    const english = {...research, title: 'BS Individual Research', credit: 1, time: []};
    assert.deepEqual(restoreLectures([...edited, ...hidden], [math, english]), {visible: [english], hidden: []});
});

test('corrupt saved entries cannot break valid custom meetings or catalog selections', () => {
    const math = {...lecture, credit: 3, time: []};
    const meeting = {date: 0, sh: 22, sm: 30, eh: 24, em: 0};
    const custom = {custom: true, title: 'Study', where: 'Library', credit: 0, time: [meeting]};
    const saved = [
        null, false, {}, 'invalid', {code: 123}, {code: 'X', group: {}}, {custom: true, title: 'Missing time'},
        {...custom, time: [null]}, {...custom, time: [{...meeting, em: 1}]},
        {...custom, time: [{...meeting, date: 7}]}, {...custom, time: [{...meeting, sh: -1}]},
        {...custom, time: [{...meeting, eh: 21}]}, {...custom, prof: 'corrupt'}, lecture
    ];
    assert.deepEqual(restoreLectures(saved, [math]), {visible: [custom, math], hidden: []});
});

const section = (code: string, group: string, title = code): Lecture => ({code, group, dept: 1, title, credit: 3, time: []});

test('courses in both timetables are found in the same section or in another one', () => {
    const [logicA, logicB, data] = [section('CS.20004', 'A'), section('CS.20004', 'B'), section('CS.20006', '')];
    const mine = [logicA, data, section('PH.20051', 'A')];
    // The records of a link are not always the same objects.
    const common = commonCourses(mine, [logicB, {...data}, section('CS.20002', '')]);
    assert.equal(common.size, 3);
    assert.equal(common.get(lectureKey(logicA)), logicB);
    assert.equal(common.get(lectureKey(logicB)), logicA);
    assert.ok(sameLecture(common.get(lectureKey(data)), data), 'a course without sections is the same one');
    assert.deepEqual(commonCourses(mine, []), new Map());
    assert.deepEqual(commonCourses([], mine), new Map());
});

test('of several sections of a course the same one is the counterpart', () => {
    const [a, b, c] = ['A', 'B', 'C'].map((group) => section('HSS.10001', group));
    const common = commonCourses([a, b], [c, b]);
    assert.equal(common.get(lectureKey(b)), b);
    assert.equal(common.get(lectureKey(a)), c);
    assert.equal(common.get(lectureKey(c)), a);
});

test('special topics and custom entries are not in common because of a shared code or title', () => {
    const custom: Lecture = {custom: true, title: 'Study', credit: 0, time: []};
    const topics = [section('CS.49900', 'A', '전산학특강<암호학 개론>'), section('CS.49900', 'B', '전산학특강<대체컴퓨팅>')];
    assert.equal(commonCourses([topics[0], custom], [topics[1], custom]).size, 0);
    assert.equal(commonCourses(topics, topics).size, 2);
});

test('a course whose code has changed since the link was made is still in common', () => {
    const math: Lecture = {...lecture, credit: 3, time: []};
    assert.equal(commonCourses([math], resolveLectures([{code: 'MAS101', group: 'A'}], [math])).size, 1);
});
