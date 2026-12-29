import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {classMinutes, classPeriods as periodsOf, conflictsWith, formatRange, freeTimes, hasOverlap, inRange, layoutBlocks, meetings, overlapLevels, overlaps, sameRange, tableDays, tableStartHour, tableEndHour, WHOLE_DAY} from '../src/lib/core/time.ts';
import {competitionRatio, formatCompetition, isCrowded} from '../src/lib/core/compete.ts';
import {isAddedByHand as addedByHand, resolveLectures, uniqueLectures} from '../src/lib/core/lectures.ts';
import {decodeShare, imageName, otlUrl, semesterUrl as urlIn, shareUrl as urlOf} from '../src/lib/core/links.ts';
import {syllabusUrl} from '../src/schools/kaist/links.ts';
import {fromText, qrUrl, toText} from '../src/lib/core/pack.ts';
import {fullPlace as placeIn, shortPlace as shortIn} from '../src/lib/core/places.ts';
import semesters from '../src/lib/core/semesters.json' with {type: 'json'};
import type {Lecture, LectureIdentity, TimeSlot} from '../src/lib/core/types.ts';
import {filterLectures as filterIn, matchesSearch, sortedDepartments, visibleLectures as visibleIn, type LectureFilters} from '../src/lib/core/catalog.ts';
import kaist from '../src/schools/kaist/index.ts';

// The rules of KAIST. Those of the others are in `schools.test.ts`.
const classPeriods = (lectures: Pick<Lecture, 'time'>[], term: number) => periodsOf(lectures, term, kaist.periods);
const isAddedByHand = (lecture: Lecture) => addedByHand(lecture, kaist);
const semesterUrl = (href: string, semester: string) => urlIn(href, semester, kaist.semesters.default);
const shareUrl = (lectures: LectureIdentity[], semester: string, catalog: LectureIdentity[]) => urlOf(lectures, semester, catalog, kaist);
const fullPlace = (where?: string | null) => placeIn(where, kaist);
const shortPlace = (where?: string | null) => shortIn(where, kaist);
const visibleLectures = <T extends {title: string}>(lectures: T[]) => visibleIn(lectures, kaist);
const filterLectures = (lectures: Lecture[], filters: LectureFilters, school: Parameters<typeof filterIn>[2] = kaist) => filterIn(lectures, filters, school);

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

/** What a syllabus link asks the ERP for. */
const searchOf = (url: string) => {
    const {searchParams} = new URL(url);
    assert.equal(searchParams.get('link'), 'estblSubjt');
    return {locale: searchParams.get('locale'), ...JSON.parse(atob(searchParams.get('params')!))};
};
const fall = {year: 2026, term: 3, locale: 'ko'} as const;

test('a syllabus link opens the syllabus of a course with one section', () => {
    const lecture = {code: 'CS.20004', prof: ['김순태']};
    assert.deepEqual(searchOf(syllabusUrl(lecture, [lecture], {year: 2012, term: 1, locale: 'en'})),
        {locale: 'en', syy: '2012', smtDivCd: '1', subjtCd: 'CS.20004', syllabusOpenYn: '1'});
});

test('a syllabus link finds one of several sections by a professor nobody else has', () => {
    const [a, b, c, d, none] = [['강지영'], ['김혜진'], ['김혜진', '이안 오클리'], ['김혜'], ['담당교수미정']].map((prof) => ({code: 'HSS.10001', prof}));
    const sections = [a, b, c, d, none];
    const ask = (lecture: typeof a) => {
        const {chrgNm, syllabusOpenYn} = searchOf(syllabusUrl(lecture, sections, fall));
        return [chrgNm, syllabusOpenYn];
    };
    assert.deepEqual(ask(a), ['강지영', '1']);
    assert.deepEqual(ask(c), ['이안 오클리', '1'], 'any professor of the section will do');
    assert.deepEqual(ask(b), ['김혜진', '0'], 'two sections: a list to choose from');
    assert.deepEqual(ask(d), ['김혜', '0'], 'the ERP also finds longer names');
    assert.deepEqual(ask(none), [undefined, '0'], 'the words for no professor are not a name');
});

test('a syllabus link looks for the part of an English name that is rarer', () => {
    const sections = [['Lee', 'So-young'], ['LEE', 'Juhyun'], ['Kim Beomjin']].map((prof) => ({code: 'HSS.10001', prof}));
    const {chrgNm, syllabusOpenYn} = searchOf(syllabusUrl(sections[0], sections, {...fall, locale: 'en'}));
    assert.deepEqual([chrgNm, syllabusOpenYn], ['So-young', '1']);
});

test('a syllabus link sends Korean names in a form that base64 and addresses take', () => {
    const lecture = {code: 'X.10000', prof: ['권미란']};
    const url = syllabusUrl(lecture, [lecture, {prof: ['김범진']}], fall);
    const encoded = /&params=([^&]*)$/.exec(url)![1];
    assert.match(encoded, /^[\w%]+$/);
    assert.match(atob(decodeURIComponent(encoded)), /"\\uad8c\\ubbf8\\ub780"/);
});

test('sections from the mathematics list are told from those of the ERP', () => {
    const time = [{date: 0, sh: 9, sm: 0, eh: 10, em: 15}];
    const lecture = {title: '미적분학 I', credit: 3, dept: 833, time, cap: 0, reg: 0};
    assert.equal(isAddedByHand(lecture), true);
    assert.equal(isAddedByHand({...lecture, cap: 90}), false);
    assert.equal(isAddedByHand({...lecture, time: []}), false, 'thesis research');
    assert.equal(isAddedByHand({...lecture, dept: 4421}), false);
});

test('OTL links', () => {
    const numbers = {'CS.10001': 744, 'CD.40002': 1418, ED101: 8542};
    const page = 'https://otl.sparcs.org/dictionary';
    assert.equal(otlUrl({code: 'CS.10001', old: 'CS101'}, numbers), page + '?courseId=744');
    assert.equal(otlUrl({code: 'ED.10001', old: 'ED101'}, numbers), page + '?courseId=8542', 'known by the former code only');
    assert.equal(otlUrl({code: 'XX.00000', old: 'XX000'}, numbers), undefined);
    assert.equal(otlUrl({code: 'XX.00000', old: null}, numbers), undefined);
    assert.equal(otlUrl({custom: true}, numbers), undefined, 'an own course');
    assert.equal(otlUrl({code: 'CS.10001'}, undefined), page, 'before the numbers are there');
});

test('nearly all courses have a number on OTL', () => {
    const numbers = JSON.parse(readFileSync(new URL('../static/otl.json', import.meta.url), 'utf8'));
    for (const semester of ['2020_3', '2025_1', '2026_1']) {
        const lectures = catalogOf(semester).filter((lecture) => !isAddedByHand(lecture));
        const without = lectures.filter((lecture) => !otlUrl(lecture, numbers));
        assert.ok(without.length <= lectures.length / 100, `${semester}: ${without.length} of ${lectures.length} have none`);
    }
});

const catalogOf = (semester: string): Lecture[] => JSON.parse(readFileSync(new URL(`../static/ko/result_${semester}.json`, import.meta.url), 'utf8')).data;

test('a share link names the semester and the code and section of each course', () => {
    const selected = [
        {code: 'CS.20004', group: 'A', dept: 4421, title: '이산구조'}, {code: 'CoE.49901', group: '', dept: 25461},
        {custom: true, title: 'Study', time: []}, {code: 'HSS.10007', group: '1B', dept: 4425}
    ];
    const url = shareUrl(selected, '2026_3', selected);
    const shared = {
        semester: '2026_3',
        lectures: [{code: 'CS.20004', group: 'A'}, {code: 'CoE.49901', group: ''}, {code: 'HSS.10007', group: '1B'}]
    };
    assert.equal(url, 'https://ttl.seorii.page/kaist#01HRPWvH4wQkYtiYJ', 'links that were made before have to open, so what follows the # never changes');
    assert.deepEqual(decodeShare(new URL(url).hash, '2026_2'), shared);
    assert.match(qrUrl(url), /^https:\/\/ttl\.seorii\.page\/kaist#-[\dA-Z]+$/);
    assert.deepEqual(decodeShare(new URL(qrUrl(url)).hash), shared, 'the capitals of a QR code');
    assert.deepEqual(decodeShare(new URL(shareUrl([], '2026_2', selected)).hash), {semester: '2026_2', lectures: []}, 'an empty timetable still has a semester');
});

test('a share link brings back every course of a catalog', () => {
    // With courses that differ only in the department, and codes that only the long links can hold.
    for (const semester of ['2026_2', '2026_3', '2021_4']) {
        const catalog = catalogOf(semester).map((lecture) => ({...lecture, group: lecture.group ?? ''}));
        for (const lectures of [catalog, ...catalog.filter(({code}) => /^(BIZ|19|BiS)/.test(code!)).map((lecture) => [lecture])]) {
            const url = new URL(shareUrl(lectures, semester, catalog));
            const share = decodeShare(url.hash, url.searchParams.get('semester'))!;
            assert.equal(share.semester, semester);
            assert.deepEqual(resolveLectures(share.lectures, catalog), uniqueLectures(lectures));
        }
    }
    const twins = catalogOf('2026_2').filter(({code}) => code === 'BIZ.91200');
    assert.deepEqual(decodeShare(new URL(shareUrl(twins, '2026_2', twins)).hash)?.lectures,
        [{code: 'BIZ.91200', group: '', dept: 8561}, {code: 'BIZ.91200', group: '', dept: 21245}]);
    const old = {code: '19.495', group: 'A', dept: 151};
    const url = shareUrl([old], '2021_4', [old]);
    assert.deepEqual(decodeShare(new URL(url).hash)?.lectures, [old]);
    assert.equal(qrUrl(url), url);
});

test('a share link takes few characters', () => {
    const courses = ['CS.20004 A', 'CS.20006 A', 'CS.20300 B', 'MAS.20001 C', 'HSS.10010 K', 'HSS.20123 '].map((course) => course.split(' '))
        .map(([code, group]) => ({code, group}));
    const {hash} = new URL(shareUrl(courses, '2026_3', courses));
    assert.ok(hash.length <= 20, hash);
});

test('departments and sections that no catalog has yet fit a share link', () => {
    const lectures = [{code: 'QED.12345', group: 'Zz9'}, {code: 'A.00000', group: ''}, {code: 'QED.99999', group: '01'}, {code: 'NewDept.10000', group: 'A'}];
    assert.deepEqual(decodeShare(new URL(shareUrl(lectures, '2099_4', lectures)).hash), {semester: '2099_4', lectures});
});

test('older share links stay readable', () => {
    assert.deepEqual(decodeShare('#263-CS20004A-CoE49901-HSS100071B', '2026_2'), {
        semester: '2026_3',
        lectures: [{code: 'CS.20004', group: 'A'}, {code: 'CoE.49901', group: ''}, {code: 'HSS.10007', group: '1B'}]
    });
    assert.deepEqual(decodeShare('#262-BIZ91200.8561-BIZ91200.21245')?.lectures,
        [{code: 'BIZ.91200', group: '', dept: 8561}, {code: 'BIZ.91200', group: '', dept: 21245}]);
    assert.deepEqual(decodeShare('262'), {semester: '2026_2', lectures: []});
    const hash = '#W3siY29kZSI6IkNTLjIwMDA0IiwiZ3JvdXAiOiJBIiwiZGVwdCI6NDQyMX0seyJjb2RlIjoiQ1MuMjAwMDYiLCJncm91cCI6IiIsImRlcHQiOjQ0MjF9XQ==';
    const lectures = [{code: 'CS.20004', group: 'A', dept: 4421}, {code: 'CS.20006', group: '', dept: 4421}];
    assert.deepEqual(decodeShare(hash, '2026_2'), {semester: '2026_2', lectures});
    assert.deepEqual(decodeShare(hash.slice(1), '2026_2'), {semester: '2026_2', lectures});
    assert.deepEqual(decodeShare(hash, null), {semester: '2026_3', lectures}, 'links without a semester are from the fall of 2026, whatever the default is now');
    assert.deepEqual(decodeShare('#W3siY29kZSI6IkNTMTAxIiwiZ3JvdXAiOiJBIn1d')?.lectures, [{code: 'CS101', group: 'A'}], 'without a department');
});

test('share links are decoded defensively', () => {
    for (const hash of [
        '', '#', '#not-base64!', '#-', '#263-', '#263-CS2000', '#263-CS.20004A', '#263-CS20004A-', '#263--CS20004A', '#263-CS20004A.', '#263-CS20004A.x',
        '#263-20004A', '#263-CS20004A-<b>', '#265-CS20004A', '#26-CS20004A', '#2026_3-CS20004A', `#263-${'A'.repeat(1e6)}`, `#263-CS20004${'A'.repeat(1e6)}!`,
        '#0', '#1', '#01', '#-', '#-1', '#-01', '#-abc', '#a_b', '#A'.padEnd(1e6, 'A'), '#-A'.padEnd(1e6, 'A'),
        btoa('{"a":1}'), btoa('[]'), btoa('[{}]'), btoa('[{"code":"CS101","custom":true}]')
    ]) assert.equal(decodeShare(hash), null, hash.slice(0, 40));
    assert.equal(decodeShare(null), null);
});

test('a damaged share link opens nothing', () => {
    const lectures = [{code: 'CS.20004', group: 'A'}, {code: 'HSS.10010', group: 'K'}, {code: 'BIZ.91200', group: ''}];
    const url = shareUrl(lectures, '2026_3', lectures);
    for (const hash of [url, qrUrl(url)].map((link) => new URL(link).hash.slice(1))) {
        const digits = hash.startsWith('-') ? '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ' : '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
        const first = hash.startsWith('-') ? 1 : 0;
        assert.ok(decodeShare(hash));
        for (let i = first; i < hash.length; i++) {
            const [before, char, after] = [hash.slice(0, i), hash[i], hash.slice(i + 1)];
            assert.equal(decodeShare(before), null, `cut after ${i} characters`);
            if (after && after[0] !== char) assert.equal(decodeShare(before + after[0] + char + after.slice(1)), null, `${i} swapped with the next one`);
            for (const other of digits) if (other !== char) assert.equal(decodeShare(before + other + after), null, `${other} at ${i}`);
        }
        for (const more of digits) assert.equal(decodeShare(hash + more), null);
    }
});

test('new share links are never taken for older ones', () => {
    for (let number = 0n; number < 100_000n; number++) {
        const text = toText(number);
        if (fromText(text) !== number || /^(?:[12W]|\d\d[1-4](?:-|$))/.test(text)) assert.fail(text);
    }
    for (const older of ['263', '263-CS20004A', 'W10=', 'W3siY29kZSI6IkNTMTAxIn1d', '16M53M2', '2HE75D2']) assert.equal(fromText(older), undefined);
});

test('the address of a semester has no shared timetable, and no parameter for the default', () => {
    const other = semesters.selectable.find((semester) => semester !== semesters.default) ?? '2020_1';
    assert.equal(semesterUrl('https://ttl.seorii.page/?utm=a#262-CS20004A', other).href, `https://ttl.seorii.page/?utm=a&semester=${other}`);
    assert.equal(semesterUrl('https://ttl.seorii.page/?semester=2020_1#W10=', semesters.default).href, 'https://ttl.seorii.page/');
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
    assert.deepEqual(filterLectures([calculus, {...programming, time: []}], {timed: true}), [calculus]);
    assert.deepEqual(filterLectures([calculus, programming], {sortMode: 0}), [programming, calculus]);
    assert.deepEqual(filterLectures([calculus, programming], {sortMode: 1}), [calculus, programming]);
    assert.deepEqual(filterLectures([calculus, programming], {sortMode: 3}), [calculus, programming]);
    assert.deepEqual(sortedDepartments(deptMap), ['1', '2']);
});
