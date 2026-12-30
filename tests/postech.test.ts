import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parseTimes, readRows, toCatalogs } from '../crawler/postech.ts';
import { placesOf } from '../src/lib/campus/places.ts';
import { lectureKey } from '../src/lib/core/lectures.ts';
import type { Catalog } from '../src/lib/core/types.ts';
import campus from '../src/schools/postech/campus.ts';
import school from '../src/schools/postech/index.ts';
import { building, englishPlace, shortPlace } from '../src/schools/postech/places.ts';

const catalog = (term: string, locale: string): Catalog => JSON.parse(readFileSync('static/postech/' + locale + '/result_' + term + '.json', 'utf8'));

test('POSTECH expands weekly meetings and leaves the short placeholder at 1 am unscheduled', () => {
	assert.deepEqual(parseTimes('화, 목 / 14:00 ~ 14:50\n 목 / 19:00 ~ 20:40 /'), [
		{ date: 1, sh: 14, sm: 0, eh: 14, em: 50 }, { date: 3, sh: 14, sm: 0, eh: 14, em: 50 },
		{ date: 3, sh: 19, sm: 0, eh: 20, em: 40 }
	]);
	assert.deepEqual(parseTimes('월 / 01:00 ~ 01:05'), []);
	assert.deepEqual(parseTimes(''), []);
	assert.throws(() => parseTimes('월 09:30'), /Unknown PLMS/);
	assert.throws(() => parseTimes('수 / 13:10 ~ 12:00'), /Invalid PLMS/);
});

test('POSTECH joins languages and departments by PLMS ID even when the order changes', () => {
	const row = (id: string, title: string) => '<tr><td>TEST101</td><td>01</td><td><a href="lists_view.php?year=2026&amp;id=' + id + '">' +
		title + '</a></td><td>인문사회과학선택</td><td>KO</td><td>월, 수 / 15:30 ~ 16:45<br/>목 / 14:00 ~ 16:45</td>' +
		'<td>제1실험동 [302-1호]세미나실<br/>무은재기념관 강의실 [302호]</td><td>0.5-0-0.5</td><td>G</td><td></td><td></td></tr>';
	const ko = [{ departments: { '001': '인문사회과학부' }, last: 1, table: row('11', '과학과 예술') + row('12', '인문학') }];
	const en = [{ departments: { '001': 'Humanities' }, last: 1, table: row('12', 'Humanities') + row('11', 'Science &amp; Art') }];
	const numbers = { 인문사회과학부: 7 };
	const result = toCatalogs({ ko, en, byDept: { '001': ko } }, numbers, 42);
	assert.deepEqual(result.en.deptMap, { 7: 'Humanities' });
	assert.equal(result.ko.data[0].title, '과학과 예술');
	assert.equal(result.en.data[0].title, 'Science & Art');
	assert.equal(result.en.data[0].credit, 0.5);
	assert.equal(result.en.data[0].time.length, 3);
	assert.equal(result.en.data[0].where, 'Laboratory Building 1 302-1\nMueunjae Memorial Hall 302');
	assert.notEqual(lectureKey(result.ko.data[0]), lectureKey(result.ko.data[1]));
	assert.throws(() => toCatalogs({ ko, en, byDept: {} }, numbers, 42), /Incomplete/);
	assert.throws(() => toCatalogs({ ko: [...ko, ...ko], en, byDept: { '001': ko } }, numbers, 42), /Duplicate/);
	assert.deepEqual(readRows('<tr><td colspan="11">조회된 강좌가 없습니다.</td></tr>'), []);
	assert.throws(() => readRows('<tr><td>missing columns</td></tr>'), /Unexpected/);
});

test('POSTECH rooms use the same campus buildings in either language', () => {
	for (const [name, code, room] of [
		['제5공학관 [B009호]강의실', 'M-07', 'B009'], ['제4공학관 세미나실 [302/304호]', 'M-05', '302/304'],
		['제1실험동 310호', 'E-08', '310'], ['C5 STUDIO1 [115호]', 'S-02', '115'], ['RIST[3326호]', 'R-04', '3326'],
		['S-01 506', 'S-01', '506']
	]) {
		assert.deepEqual(building(name), { code, room });
		assert.deepEqual(building(englishPlace(name)), { code, room });
	}
	assert.equal(shortPlace('박태준학술정보관 이용자 교육실 [506호]'), '학술정보관 506');
	assert.equal(building('온라인 강의실 [003호]'), null);
	assert.equal(building('C500 310'), null);
});

test('POSTECH published catalogs retain section identity, credits, times and all assigned rooms', () => {
	for (const term of school.semesters.selectable) {
		const ko = catalog(term, 'ko'), en = catalog(term, 'en');
		assert.equal(ko.data.length, en.data.length);
		assert.ok(ko.data.some((course) => course.time.length), term);
		assert.equal(new Set(ko.data.map(lectureKey)).size, ko.data.length);
		for (const [i, course] of ko.data.entries()) {
			const other = en.data[i];
			assert.equal(lectureKey(course), lectureKey(other));
			assert.equal(course.kcode, other.kcode);
			assert.equal(course.credit, other.credit);
			assert.deepEqual(course.time, other.time);
			assert.ok(course.dept && ko.deptMap[course.dept] && en.deptMap[course.dept]);
			assert.ok(school.types.ko.includes(course.type!) && school.types.en.includes(other.type!));
			assert.deepEqual(placesOf(course.where, school, campus), placesOf(other.where, school, campus));
			for (const line of course.where?.split('\n') ?? []) {
				if (!line.startsWith('온라인')) assert.equal(placesOf(line, school, campus).length, 1, line);
			}
		}
	}
	const lecture = catalog('2026_3', 'ko').data.find(({ code }) => code === 'CSED211')!;
	assert.equal(school.syllabus?.(lecture, [], { year: 2026, term: 3, locale: 'ko' }),
		'https://plms.postech.ac.kr/local/ubion/course/syllabusV.php?id=15720&lang=ko');
});
