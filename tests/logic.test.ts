import assert from 'node:assert/strict';
import test from 'node:test';
import {formatRange, hasOverlap, inSlot, layoutBlocks, overlapLevels, overlaps, parseSlotKey, slotKey, tableDays, tableStartHour, tableEndHour, timeSegments} from '../src/lib/core/time.ts';
import {competitionColor, competitionRatio, formatCompetition} from '../src/lib/core/compete.ts';
import {decodeShare, encodeShare, otlUrl, shareUrl, syllabusUrl} from '../src/lib/core/links.ts';
import {courseColor} from '../src/lib/core/palette.ts';
import type {Lecture, TimeSlot} from '../src/lib/core/types.ts';
import {filterLectures, matchesSearch, sortedDepartments, visibleLectures} from '../src/lib/core/catalog.ts';

const slot = (date: number, sh: number, sm: number, eh: number, em: number): TimeSlot => ({date, sh, sm, eh, em});
const mon9 = slot(0, 9, 0, 10, 30);
const mon10 = slot(0, 10, 0, 11, 0);
const mon1030 = slot(0, 10, 30, 12, 0);
const tue9 = slot(1, 9, 0, 10, 30);

test('time ranges are formatted with padded minutes', () => {
    assert.equal(formatRange(slot(0, 9, 5, 10, 30)), '9:05 - 10:30');
});

test('slots overlap only on the same day and when the ranges intersect', () => {
    assert.ok(overlaps(mon9, mon10));
    assert.ok(overlaps(mon10, mon9));
    assert.equal(overlaps(mon9, mon1030), false, 'back-to-back classes do not collide');
    assert.equal(overlaps(mon9, tue9), false);
    assert.ok(overlaps(slot(0, 9, 0, 12, 0), mon10), 'containment collides');
});

test('overlap levels place colliding slots side by side', () => {
    const lectures = [{time: [mon9, tue9]}, {time: [mon10]}];
    assert.deepEqual(overlapLevels(lectures), [[0, 2], [0, 1], [1, 2]]);
    assert.ok(hasOverlap(lectures));
    assert.equal(hasOverlap([{time: [mon9]}, {time: [mon1030]}]), false);
});

test('blocks are placed per lecture and meeting', () => {
    const lectures = [{time: [mon9, tue9]}, {time: [mon10]}];
    assert.deepEqual(layoutBlocks(lectures), [
        [{slot: mon9, column: 0, columns: 2}, {slot: tue9, column: 0, columns: 1}],
        [{slot: mon10, column: 1, columns: 2}],
    ]);
});

test('the grid fits early and weekend meetings without changing the default week', () => {
    assert.equal(tableStartHour([]), 9);
    assert.deepEqual(tableDays([]), [0, 1, 2, 3, 4]);
    const lectures = [{time: [slot(5, 6, 15, 7, 30), mon9]}];
    assert.equal(tableStartHour(lectures), 6);
    assert.deepEqual(tableDays(lectures), [0, 1, 2, 3, 4, 5]);
    assert.deepEqual(tableDays([{time: [slot(6, 12, 0, 13, 0)]}]), [0, 1, 2, 3, 4, 5, 6]);
    assert.deepEqual(timeSegments(lectures, 0)[0], [375, 450]);
});

test('the table extends past 18:00 only when a lecture needs it', () => {
    assert.equal(tableEndHour([]), 18);
    assert.equal(tableEndHour([{time: [slot(0, 18, 0, 19, 0)]}]), 19);
    assert.equal(tableEndHour([{time: [slot(0, 18, 0, 19, 30)]}]), 20);
});

test('time segments split the day at every lecture boundary after 9:00', () => {
    const lectures = [{time: [slot(0, 8, 0, 9, 0), mon9]}, {time: [mon10]}];
    assert.deepEqual(timeSegments(lectures), [[540, 600], [600, 630], [630, 660]]);
});

test('slot keys round-trip and filter lectures in session', () => {
    assert.deepEqual(parseSlotKey(slotKey(3, 600)), {date: 3, start: 600});
    assert.equal(parseSlotKey('garbage'), null);
    assert.ok(inSlot({time: [mon9]}, slotKey(0, 600)));
    assert.equal(inSlot({time: [mon9]}, slotKey(0, 630)), false, 'a class ending at 10:30 is not in the 10:30 slot');
    assert.ok(inSlot({time: []}, null), 'no slot means no filter');
});

test('competition ratio and label', () => {
    assert.equal(competitionRatio({cap: 0, reg: 10}), 0);
    assert.equal(formatCompetition({cap: 40, reg: 60}), '1.5');
    assert.equal(formatCompetition({cap: 100, reg: 1}), '<0.1');
    assert.equal(formatCompetition({cap: 100, reg: 0}), ' - ');
});

test('competition colour blends towards the base colour', () => {
    const options = {base: 'var(--surface)', weight: 50};
    assert.equal(competitionColor(0, options), 'var(--surface)');
    assert.equal(competitionColor(1.5, options), 'color-mix(in srgb, color-mix(in srgb, #f9f871, #f97171 50%), var(--surface) 50%)');
    assert.equal(competitionColor(3, options), 'color-mix(in srgb, #f97171, var(--surface) 50%)');
});

test('syllabus and OTL links', () => {
    assert.equal(syllabusUrl({year: 2026, term: 3, kcode: '36.402', dept: 182, group: 'A'}),
        'https://cais.kaist.ac.kr/syllabusInfo?year=2026&term=3&subject_no=36.402&dept_id=182&lecture_class=A');
    assert.equal(otlUrl({code: 'CD.40002', old: 'CD402'}), 'https://otl.sparcs.org/dictionary?startCourseId=1418',
        'current course codes resolve through the legacy code');
    assert.equal(otlUrl({code: 'CS101'}), 'https://otl.sparcs.org/dictionary?startCourseId=744');
    assert.equal(otlUrl({code: 'XX.00000', old: 'XX000'}), undefined);
});

test('share links keep catalog identity only and decode defensively', () => {
    const selected = [{code: 'MAS.10001', group: 'A', dept: 833, title: 'Calculus'}, {custom: true, title: 'Study', time: []}];
    const hash = encodeShare(selected);
    assert.deepEqual(decodeShare(hash), [{code: 'MAS.10001', group: 'A', dept: 833}]);
    assert.deepEqual(decodeShare(`#${hash}`), [{code: 'MAS.10001', group: 'A', dept: 833}]);
    const url = new URL(shareUrl(selected, '2026_2'));
    assert.equal(url.searchParams.get('semester'), '2026_2');
    assert.equal(url.hash, `#${hash}`);
    assert.equal(decodeShare(''), null);
    assert.equal(decodeShare('#not-base64!'), null);
    assert.equal(decodeShare(btoa('{"a":1}')), null);
    assert.equal(decodeShare(encodeShare([])), null);
    assert.equal(decodeShare(btoa('[{"code":"CS101","custom":true}]')), null);
    assert.equal(decodeShare(btoa('[{}]')), null);
    assert.deepEqual(decodeShare(btoa('[{"code":"CS101","group":"A"}]')), [{code: 'CS101', group: 'A'}]);
});

test('course colours are stable per section', () => {
    const a = {code: 'MAS.10001', group: 'A'};
    assert.equal(courseColor(a), courseColor({...a}));
    assert.match(courseColor({custom: true, title: 'Study'}), /^#[0-9A-F]{6}$/);
});

test('catalog search, filters and sorting', () => {
    const deptMap: Record<string, string> = {1: '수리과학과', 2: '전산학부'};
    const calculus: Lecture = {credit: 3, code: 'MAS.10001', old: 'MAS101', group: 'A', dept: 1, title: '미적분학 I', prof: ['홍길동'], type: '기초필수', time: [mon9], cap: 100, reg: 150};
    const programming: Lecture = {credit: 3, code: 'CS.10001', old: 'CS101', group: 'A', dept: 2, title: '프로그래밍기초', prof: ['김철수'], type: '기초필수', time: [tue9], cap: 100, reg: 50};
    const thesis: Lecture = {credit: 3, code: 'CS.49000', group: '', dept: 2, title: '개별연구', prof: [], time: [], cap: 0, reg: 0};
    const all = [calculus, programming, thesis];

    assert.deepEqual(visibleLectures(all), [calculus, programming]);
    assert.ok(matchesSearch(calculus, '적분', deptMap));
    assert.ok(matchesSearch(calculus, 'mas101', deptMap), 'legacy codes are searchable');
    assert.ok(matchesSearch(programming, '전산', deptMap), 'department names are searchable');
    assert.equal(matchesSearch(programming, '적분', deptMap), false);

    assert.deepEqual(filterLectures([calculus, programming], {dept: '2', deptMap}), [programming]);
    assert.deepEqual(filterLectures([calculus, programming], {slot: slotKey(0, 540)}), [calculus]);
    assert.deepEqual(filterLectures([calculus, programming], {sortMode: 0}), [programming, calculus]);
    assert.deepEqual(filterLectures([calculus, programming], {sortMode: 1}), [calculus, programming]);
    assert.deepEqual(filterLectures([calculus, programming], {sortMode: 3}), [calculus, programming]);
    assert.deepEqual(sortedDepartments(deptMap), ['1', '2']);
});
