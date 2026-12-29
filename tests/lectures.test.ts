import assert from 'node:assert/strict';
import test from 'node:test';
import type {Lecture, LectureIdentity} from '../src/lib/core/types.ts';
import {commonCourses, counterparts, diffCourses, differs, lectureKey, resolveLectures, restoreLectures, sameLecture, standsOut, toggleLecture, uniqueLectures} from '../src/lib/core/lectures.ts';
import {diffFigures, diffSentence} from '../src/lib/string/diff.ts';
import en from '../src/lib/string/en.ts';
import ko from '../src/lib/string/ko.ts';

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
    const elsewhere = {...custom, where: 'Library'};
    const topics = [section('CS.49900', 'A', '전산학특강<암호학 개론>'), section('CS.49900', 'B', '전산학특강<대체컴퓨팅>')];
    assert.equal(commonCourses([topics[0], custom], [topics[1], elsewhere]).size, 0);
    assert.equal(commonCourses(topics, topics).size, 2);
});

test('a course whose code has changed since the link was made is still in common', () => {
    const math: Lecture = {...lecture, credit: 3, time: []};
    assert.equal(commonCourses([math], resolveLectures([{code: 'MAS101', group: 'A'}], [math])).size, 1);
});

const titles = (from: Lecture[], to: Lecture[]) => {
    const {added, removed, moved, same} = diffCourses(from, to);
    const name = ({title, group}: Lecture) => title + (group || '');
    const pair = (lectures: Lecture[]) => lectures.map(name).join('>');
    return {added: added.map(name), removed: removed.map(name), moved: moved.map(pair), same: same.map(pair)};
};

test('the difference between two timetables tells sections of a course from other courses', () => {
    const [logicA, logicB, data, os] = [section('L', 'A'), section('L', 'B'), section('D', ''), section('O', '')];
    assert.deepEqual(titles([logicA, data], [{...data}, logicB, os]), {added: ['O'], removed: [], moved: ['LA>LB'], same: ['D>D']});
    assert.deepEqual(titles([{...data}, logicB, os], [logicA, data]), {added: [], removed: ['O'], moved: ['LB>LA'], same: ['D>D']});
    assert.deepEqual(titles([], [data]), {added: ['D'], removed: [], moved: [], same: []});
    assert.ok(differs(diffCourses([logicA], [logicB])));
    assert.ok(!differs(diffCourses([logicA, data], [{...data}, {...logicA}])), 'the order does not matter');
});

test('every course has one counterpart at most, the same section before another', () => {
    const [a, b, c] = ['A', 'B', 'C'].map((group) => section('W', group));
    assert.deepEqual(titles([a, b], [c, b]), {added: [], removed: [], moved: ['WA>WC'], same: ['WB>WB']});
    assert.deepEqual(titles([a], [b, a]), {added: ['WB'], removed: [], moved: [], same: ['WA>WA']});
    assert.deepEqual(titles([a, b, c], [b]), {added: [], removed: ['WA', 'WC'], moved: [], same: ['WB>WB']});
});

test('special topics with the same code are different courses', () => {
    const topics = [section('CS.49900', 'A', 'Crypto'), section('CS.49900', 'B', 'Quantum'), section('CS.49900', 'C', 'Quantum')];
    assert.deepEqual(titles([topics[0]], [topics[1]]), {added: ['QuantumB'], removed: ['CryptoA'], moved: [], same: []});
    assert.deepEqual(titles([topics[1]], [topics[2]]).moved, ['QuantumB>QuantumC']);
});

test('custom entries are the same if they say the same, however often each is there', () => {
    const time = [{date: 4, sh: 17, sm: 0, eh: 19, em: 0}];
    const club: Lecture = {custom: true, title: 'Club', where: '', time, credit: 0};
    // Saved and read again. An empty place can be missing, and the parts of a time can come in any order.
    const copy = (): Lecture => ({custom: true, title: 'Club', time: [{em: 0, eh: 19, sm: 0, sh: 17, date: 4}], credit: 0});
    assert.deepEqual(titles([club], [copy()]).same, ['Club>Club']);
    for (const other of [{...club, title: 'Band'}, {...club, where: 'E11'}, {...club, time: [{...time[0], date: 3}]}, section('Club', '')]) {
        const {added, removed} = diffCourses([club], [other]);
        assert.deepEqual([added, removed], [[other], [club]]);
    }
    const {added, removed, same} = diffCourses([club, copy()], [copy()]);
    assert.deepEqual([added.length, removed.length, same.length], [0, 1, 1]);
});

test('courses that the current language does not have are no difference', () => {
    const math = section('MAS.10001', 'A');
    const custom = {custom: true, title: 'Club', time: [{date: 4, sh: 17, sm: 0, eh: 19, em: 0}]};
    const saved = [[math, {code: 'XX.10000', group: 'Z'}, custom], [{...custom}, {code: 'XX.10000', group: ''}, math]];
    const [from, to] = saved.map((entries) => restoreLectures(entries, [math]).visible);
    assert.ok(!differs(diffCourses(from, to)));
});

test('what is common stands out, or what is different', () => {
    const custom: Lecture = {custom: true, title: 'Club', time: [{date: 4, sh: 17, sm: 0, eh: 19, em: 0}], credit: 0};
    const [logicA, logicB, data, os] = [section('L', 'A'), section('L', 'B'), section('D', ''), section('O', '')];
    const [mine, theirs] = [[logicA, data, custom], [logicB, {...data}, os, {...custom}]];
    const common = counterparts(diffCourses(mine, theirs));
    const out = (list: Lecture[], highlight: Parameters<typeof standsOut>[2]) => list.filter((item) => standsOut(item, common, highlight)).map(({title}) => title);
    assert.deepEqual(out(mine, 'common'), ['L', 'D', 'Club']);
    assert.deepEqual(out(theirs, 'common'), ['L', 'D', 'Club']);
    assert.deepEqual(out(mine, 'different'), ['L']);
    assert.deepEqual(out(theirs, 'different'), ['L', 'O']);
    assert.deepEqual(out(mine, 'none'), []);
});

test('a difference is told in figures and in sentences', () => {
    const [logicA, logicB, data, os] = [section('L', 'A'), section('L', 'B'), section('D', ''), section('O', '')];
    const both = diffCourses([logicA, data], [logicB, os]);
    assert.equal(diffFigures(ko, both), '+1 −1 · 분반 1');
    assert.equal(diffSentence(ko, both), '지금 시간표와 비교하면 1과목이 더 있어요. 1과목이 없어요. 1과목은 분반이 달라요.');
    assert.equal(diffSentence(en, both), 'Compared with the current one: More courses: 1. Missing courses: 1. Other sections: 1.');
    assert.equal(diffFigures(ko, diffCourses([], [data, os])), '+2');
    assert.equal(diffFigures(en, diffCourses([logicA], [logicB])), 'Sections 1');
    assert.equal(diffFigures(ko, diffCourses([data], [data])), '같음');
    assert.equal(diffSentence(en, diffCourses([data], [data])), 'Compared with the current one: All courses are the same');
});
