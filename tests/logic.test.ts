import assert from 'node:assert/strict';
import test from 'node:test';
import {classMinutes, classPeriods, conflictsWith, formatRange, freeTimes, hasOverlap, inRange, layoutBlocks, meetings, overlapLevels, overlaps, sameRange, tableDays, tableStartHour, tableEndHour, WHOLE_DAY} from '../src/lib/core/time.ts';
import {competitionRatio, formatCompetition, isCrowded} from '../src/lib/core/compete.ts';
import {decodeShare, encodeShare, imageName, otlUrl, shareUrl, syllabusUrl} from '../src/lib/core/links.ts';
import {fullPlace, shortPlace} from '../src/lib/core/places.ts';
import type {Lecture, TimeSlot} from '../src/lib/core/types.ts';
import {filterLectures, matchesSearch, sortedDepartments, visibleLectures} from '../src/lib/core/catalog.ts';

const slot = (date: number, sh: number, sm: number, eh: number, em: number): TimeSlot => ({date, sh, sm, eh, em});
const mon9 = slot(0, 9, 0, 10, 30);
const mon10 = slot(0, 10, 0, 11, 0);
const mon1030 = slot(0, 10, 30, 12, 0);
const tue9 = slot(1, 9, 0, 10, 30);

test('time ranges are formatted with padded minutes', () => {
    assert.equal(formatRange(slot(0, 9, 5, 10, 30)), '9:05–10:30');
});

test('slots overlap only on the same day and when the ranges intersect', () => {
    assert.ok(overlaps(mon9, mon10));
    assert.ok(overlaps(mon10, mon9));
    assert.equal(overlaps(mon9, mon1030), false, 'back-to-back classes do not collide');
    assert.equal(overlaps(mon9, tue9), false);
    assert.ok(overlaps(slot(0, 9, 0, 12, 0), mon10), 'containment collides');
});

test('days with the same times are listed together', () => {
    const wed1030 = slot(2, 10, 30, 12, 0);
    assert.deepEqual(meetings({time: [mon1030, wed1030, tue9]}), [{days: [0, 2], range: '10:30–12:00'}, {days: [1], range: '9:00–10:30'}]);
    assert.deepEqual(meetings({time: []}), []);
});

test('courses that meet at the same time are in conflict, but not with themselves', () => {
    const a = {time: [mon9, tue9]}, b = {time: [mon10]}, c = {time: [mon1030]};
    assert.deepEqual(conflictsWith(a, [a, b, c]), [b]);
    assert.deepEqual(conflictsWith({time: []}, [a, b]), []);
});

test('a day adds up its classes and names the breaks between them', () => {
    const day = [{time: [mon9]}, {time: [mon10]}, {time: [slot(0, 12, 0, 13, 0)]}, {time: [slot(0, 16, 0, 17, 0)]}, {time: [tue9]}];
    assert.equal(classMinutes(day, 0), 240, 'overlapping time counts once');
    assert.deepEqual(freeTimes(day, 0), [[660, 720]], 'the three hours from 13:00 are too long to be a break');
    assert.deepEqual(freeTimes(day, 1), []);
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
    assert.deepEqual(classPeriods(lectures, 1)[0], [375, 540]);
});

test('the table extends past 18:00 only when a lecture needs it', () => {
    assert.equal(tableEndHour([]), 18);
    assert.equal(tableEndHour([{time: [slot(0, 18, 0, 19, 0)]}]), 19);
    assert.equal(tableEndHour([{time: [slot(0, 18, 0, 19, 30)]}]), 20);
});

test('class periods follow the term and leave out hours without classes', () => {
    const lectures = [{time: [mon9]}, {time: [slot(2, 14, 30, 17, 0)]}, {time: [slot(4, 19, 0, 21, 45)]}];
    assert.deepEqual(classPeriods(lectures, 3), [[540, 630], [870, 960], [960, 1050], [1140, 1305]]);
    assert.deepEqual(classPeriods(lectures, 4), [[540, 660], [780, 900], [900, 1020], [1140, 1305]]);
    assert.deepEqual(classPeriods([], 1), []);
});

test('a time range covers one period, a whole day or a time of every day', () => {
    const lecture = {time: [mon9, slot(2, 13, 0, 16, 0)]};
    assert.ok(inRange(lecture, {date: 0, start: 540, end: 630}));
    assert.equal(inRange(lecture, {date: 0, start: 630, end: 720}), false, 'a class ending at 10:30 is not in the period from 10:30');
    assert.ok(inRange(lecture, {date: 2, start: 870, end: 960}), 'a long class is in each of its periods');
    assert.ok(inRange(lecture, {date: null, start: 780, end: 870}));
    assert.equal(inRange(lecture, {date: 1, start: WHOLE_DAY[0], end: WHOLE_DAY[1]}), false);
    assert.ok(inRange({time: []}, null), 'no range means no filter');
    assert.ok(sameRange(null, null));
    assert.ok(sameRange({date: null, start: 540, end: 630}, {date: null, start: 540, end: 630}));
    assert.equal(sameRange({date: null, start: 540, end: 630}, {date: 0, start: 540, end: 630}), false);
    assert.equal(sameRange(null, {date: null, start: 540, end: 630}), false);
});

test('competition ratio and label', () => {
    assert.equal(competitionRatio({cap: 0, reg: 10}), 0);
    assert.equal(formatCompetition({cap: 40, reg: 60}), '1.5:1');
    assert.equal(formatCompetition({cap: 100, reg: 1}), '<0.1:1');
    assert.equal(formatCompetition({cap: 100, reg: 0}), '–');
});

test('courses with half as many applicants again as seats are crowded', () => {
    assert.equal(isCrowded({cap: 40, reg: 59}), false);
    assert.equal(isCrowded({cap: 40, reg: 60}), true);
    assert.equal(isCrowded({cap: 0, reg: 60}), false, 'without a number of seats');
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

test('images are named after the time they were made', () => {
    assert.equal(imageName(new Date(2026, 8, 1, 9, 5, 3)), 'TTL_2026-09-01_09-05-03.png');
    assert.notEqual(imageName(new Date(2026, 8, 1, 9, 5, 3)), imageName(new Date(2026, 8, 1, 9, 5, 4)));
});

test('room names shrink to the building number and the room', () => {
    assert.equal(shortPlace('(E11) 창의학습관 (401호)강의실'), 'E11 401호');
    assert.equal(shortPlace('(N1) 김병호김삼열IT융합빌딩 (201호)강의실-이융 강의실(계단식 강의실)'), 'N1 201호');
    assert.equal(shortPlace('(W1-3) 응용공학동 (2501-3호)강의실-공동강의실'), 'W1-3 2501-3호');
    assert.equal(shortPlace('(E6-1) 자연과학동 공동강의실(1501)'), 'E6-1 1501');
    assert.equal(shortPlace('(W8) 교육지원동 (W8) 교육지원동 1층'), 'W8');
    assert.equal(shortPlace('(501) 본원캠퍼스기타(기타) 비대면강의(시험장소 별도)'), '비대면강의');
    assert.equal(shortPlace('(E3-2) Information & Electronics B/D'), 'E3-2', 'English catalogs rarely name the room');
    assert.equal(shortPlace('(E11) 창의학습관 \n(303)  (교양분관) 3427'), 'E11', 'the room belongs to the other building');
    assert.equal(shortPlace('(E7) 의과학연구센터 원격강의실'), 'E7');
    assert.equal(shortPlace('학생회관 앞'), '학생회관 앞', 'a custom entry');
    assert.equal(shortPlace(' '), '');
    assert.equal(shortPlace(undefined), '');
});

test('a place off the main campus keeps the name of its building', () => {
    assert.equal(shortPlace('(2) 수펙스경영관 (S144호)강의실-103강의실'), '수펙스경영관 (S144호)강의실-103강의실');
    assert.equal(shortPlace('(9) 9호관 (9509호)강의실-세미나실 겸용'), '9호관 (9509호)강의실-세미나실 겸용');
    assert.equal(shortPlace('(501) 본원캠퍼스기타(기타) 세종중앙타운 세종강의실 514호'), '세종중앙타운 세종강의실 514호');
    assert.equal(shortPlace('(Z03) 청주SB플라자(기타) (3002호)세미나실(기타)'), '청주SB플라자 (3002호)세미나실');
    assert.equal(shortPlace('(D) Dogok Facility 101호'), 'Dogok Facility 101호');
    assert.equal(shortPlace('(207)  (도곡캠퍼스) 103호'), '(도곡캠퍼스) 103호');
    assert.equal(shortPlace('(0)  N11 3105'), 'N11 3105');
});

test('the nicknames of buildings mean the buildings', () => {
    assert.equal(fullPlace('창의 311'), '(E11) 창의학습관 (311호)');
    assert.equal(fullPlace('자연 3435\n산경 1225호'), '(E6-1) 자연과학동 (3435호)\n(E2-1) 산업경영학동 (1225호)');
    assert.equal(shortPlace('창의 311'), 'E11 311호');
    for (const place of ['(E11) 창의학습관 (311호)', '창의학습관 311', '창의 라운지', '창원대강의실']) assert.equal(fullPlace(place), place);
    assert.equal(fullPlace(undefined), '');
});

test('an online course is short, and "other" is no place', () => {
    assert.equal(shortPlace('(501) 본원캠퍼스기타(기타) Online'), 'Online');
    assert.equal(shortPlace('(0) 기타 100% online'), 'online');
    assert.equal(shortPlace('(0)  원격수업(2/20,2/27,3/13)'), '원격수업');
    assert.equal(shortPlace('(0) 기타 '), '');
    assert.equal(shortPlace('(501) 본원캠퍼스기타(기타) '), '');
    assert.equal(shortPlace('(0) 기타 \n(2) Supex Building 401호'), 'Supex Building 401호');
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
    assert.deepEqual(filterLectures([calculus, programming], {around: [calculus]}), [programming, calculus], 'a course does not overlap itself');
    assert.deepEqual(filterLectures([calculus, programming], {around: [{...programming, time: [mon10]}]}), [programming]);
    assert.deepEqual(filterLectures([calculus, programming], {sortMode: 0}), [programming, calculus]);
    assert.deepEqual(filterLectures([calculus, programming], {sortMode: 1}), [calculus, programming]);
    assert.deepEqual(filterLectures([calculus, programming], {sortMode: 3}), [calculus, programming]);
    assert.deepEqual(sortedDepartments(deptMap), ['1', '2']);
});
