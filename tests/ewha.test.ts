import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parseTimes, toCatalogs, type Row } from '../crawler/ewha.ts';
import { placesOf } from '../src/lib/campus/places.ts';
import type { Catalog } from '../src/lib/core/types.ts';
import campus from '../src/schools/ewha/campus.ts';
import school from '../src/schools/ewha/index.ts';
import { building, fullPlace, shortPlace } from '../src/schools/ewha/places.ts';
import { shortDept, shortType } from '../src/schools/ewha/short.ts';

test('Ewha pairs weekday and period lines and keeps the breaks inside a block', () => {
	const times = (DAY_CD_E: string, HOUR1_E: string) => parseTimes({ DAY_CD_E, HOUR1_E, SISU: '3.0' }, 3);
	assert.deepEqual(times('목\r\n월\r\n목', '8~9\r\n2~2\r\n8~9'), [
		{ date: 0, sh: 9, sm: 30, eh: 10, em: 45 }, { date: 3, sh: 18, sm: 30, eh: 21, em: 15 }
	]);
	assert.deepEqual(times('', ''), []);
	assert.throws(() => times('월', '1~2\n3~4'), /numbers/);
	assert.throws(() => times('월', '0~2'), /period/);
	assert.throws(() => times('전체', '1~1'), /weekday/);
});

test('a summer course meets on four weekdays and a winter course on five, by contact hours', () => {
	assert.deepEqual(parseTimes({ DAY_CD_E: '전체', HOUR1_E: '1~1', SISU: '2.0' }, 2),
		[0, 1, 2, 3].map((date) => ({ date, sh: 9, sm: 0, eh: 10, em: 40 })));
	assert.deepEqual(parseTimes({ DAY_CD_E: '전체', HOUR1_E: '2~2', SISU: '3.0' }, 4),
		[0, 1, 2, 3, 4].map((date) => ({ date, sh: 12, sm: 30, eh: 15, em: 15 })));
});

test('the same section under two searches counts once, preserving names, numbers and English titles', () => {
	const row: Row = {
		SUBJECT_CD: '20025', CLASS_NUM: '01', SUBJECT_NM_KOR: '한국인의언어구조', ISU_CD_NM: '전선', CURRI_AREA_NM: '',
		CLS_MAJ_CD_NM: '국어국문학과', PROF_HNAME: '홍길동/\r\nKim, Jane', CREDIT: '3.0', SISU: '3.0',
		DAY_CD_E: '월\r\n목', HOUR1_E: '4~4\r\n5~5', ROOM_NM_E: '학413\r\n학413', LECTURE_TYPE: '대면수업', TOT_PERSON: '50'
	};
	const second = { ...row, CLASS_NUM: '02', ISU_CD_NM: '교양', CURRI_AREA_NM: '핵심교양(문학과언어)', CLS_MAJ_CD_NM: '호크마교양대학' };
	const numbers = { 국어국문학과: 7 };
	const { ko, en } = toCatalogs([row, second, row], [{ ...row, SUBJECT_NM_KOR: 'Korean Language Structure' }], numbers, 3, 123);
	assert.deepEqual(numbers, { 국어국문학과: 7, 호크마교양대학: 8 });
	assert.deepEqual(ko.data.map(({ code, group, type, dept }) => [code, group, type, dept]), [
		['20025', '01', '전공선택', 7], ['20025', '02', '핵심교양(문학과언어)', 8]
	]);
	assert.deepEqual(ko.data[0].prof, ['홍길동', 'Kim, Jane']);
	assert.equal(ko.data[0].where, '학413 (학관)');
	assert.equal(ko.data[0].cap, 50);
	assert.equal(en.data[0].where, '학413 (Hak-gwan)');
	assert.equal(en.data[0].title, 'Korean Language Structure');
	assert.equal(en.data[1].title, second.SUBJECT_NM_KOR);
	assert.equal(shortType(ko.data[1].type!), '핵교');
	assert.equal(school.isType!('전공선택(교직)', '전공선택'), false);
});

test('Ewha room prefixes distinguish wing B from a basement, even on the shared outlines', () => {
	assert.deepEqual(building('교B115'), { code: '교B', room: '115' });
	assert.deepEqual(building('교BB115'), { code: '교B', room: 'B115' });
	assert.deepEqual(building('ECC B154'), { code: '캠', room: 'B154' });
	assert.deepEqual(building('공대강당'), { code: '공학A', room: '공대강당' });
	assert.equal(building('국제학부'), null);
	assert.equal(shortPlace('조형C101(ST-1) (Arts & Design Building C)'), '조형C101(ST-1)');
	assert.equal(fullPlace('포B115\n캠B154'), '포B115 (이화·포스코관)\n캠B154 (이화캠퍼스복합단지)');
	assert.deepEqual(placesOf('교B115\n동창302', school, campus), [{ code: '교A', room: '교B-115' }, { code: '생활', room: '동창-302' }]);
});

test('Ewha catalogs in both languages share identity, time and place, and all numbered rooms are on the map', () => {
	for (const term of school.semesters.selectable) {
		const catalog = (locale: string): Catalog => JSON.parse(readFileSync(`static/ewha/${locale}/result_${term}.json`, 'utf8'));
		const ko = catalog('ko'), en = catalog('en');
		assert.equal(ko.data.length, en.data.length);
		assert.ok(ko.data.length > 100);
		assert.equal(new Set(ko.data.map(({ code, group }) => code + '/' + group)).size, ko.data.length);
		const labels = Object.values(ko.deptMap).map(shortDept);
		assert.equal(new Set(labels).size, labels.length);
		for (const [i, lecture] of ko.data.entries()) {
			const other = en.data[i];
			for (const key of ['code', 'group', 'dept', 'time', 'credit'] as const) assert.deepEqual(lecture[key], other[key]);
			const places = placesOf(lecture.where, school, campus);
			assert.deepEqual(placesOf(other.where, school, campus), places);
			for (const line of lecture.where?.split('\n') ?? []) {
				if (/\d/.test(line)) assert.ok(placesOf(line, school, campus).length, line);
			}
			assert.equal(school.types.ko.filter((name) => school.isType!(lecture.type!, name)).length, 1, lecture.type);
			assert.equal(school.types.en.filter((name) => school.isType!(other.type!, name)).length, 1, other.type);
		}
	}
});
