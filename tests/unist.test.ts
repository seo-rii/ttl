import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { meetings, readTable, toCatalogs, type Row } from '../crawler/unist.ts';
import { placesOf } from '../src/lib/campus/places.ts';
import type { Catalog } from '../src/lib/core/types.ts';
import campus from '../src/schools/unist/campus.ts';
import school from '../src/schools/unist/index.ts';
import { building, fullPlace, shortPlace } from '../src/schools/unist/places.ts';

test('UNIST preserves the actual end time and groups repetitions by room', () => {
	assert.deepEqual(meetings('화 목 10:30-12:10 (110-N106-1)\n화 10:30-12:10 (108-318(G))'), {
		time: [1, 3].map((date) => ({ date, sh: 10, sm: 30, eh: 12, em: 10 })),
		rooms: ['110-N106-1', '108-318(G)']
	});
	assert.deepEqual(meetings('금 16:00-17:15 (Online)\n금 17:30-18:45 ()'), {
		time: [{ date: 4, sh: 16, sm: 0, eh: 17, em: 15 }, { date: 4, sh: 17, sm: 30, eh: 18, em: 45 }],
		rooms: ['Online']
	});
	assert.deepEqual(meetings('(251-506)'), { time: [], rooms: ['251-506'] });
	assert.deepEqual(meetings(''), { time: [], rooms: [] });
	assert.throws(() => meetings('수 20:00-18:30 (110-N106-1)'), /Invalid hours/);
	assert.throws(() => meetings('화목3교시'), /Unknown/);
});

test('UNIST reads by column heading and does not retain course notes', () => {
	const head = ['개설학과', '교과목명', '과목번호', '교수명', '강의시간(강의실)', '학점/이론/실습', '정원', '수강대상', '과정'];
	const row = ['컴퓨터공학과', '수업', 'CSE30201', '김이름', '화 목 10:30-12:10 (110-N106-1)', '3/2.0/2.0', '20', 'note', '학사과정'];
	assert.deepEqual(readTable([head, row], 'ko'), [{
		department: '컴퓨터공학과', section: 'CSE30201', title: '수업', professors: '김이름', credits: '3/2.0/2.0',
		capacity: '20', meeting: '화 목 10:30-12:10 (110-N106-1)', level: '학사과정'
	}]);
	assert.deepEqual(readTable([head, ['해당 테이블에 데이터가 없습니다.']], 'ko'), []);
	assert.throws(() => readTable([head.slice(1), row], 'ko'), /개설학과/);
});

test('a section recognised by several departments is listed once with its own offering department', () => {
	const row: Row = {
		department: '수리과학과', section: 'MTH20401', title: '수학', professors: '김이름\n이이름',
		credits: '3/3.0/0.0', capacity: '40', meeting: '수 13:00-14:15 (104동 E101호)', level: '학사과정'
	};
	const another = { ...row, section: 'MTH20402' };
	const numbers = { 물리학과: 4 };
	const { ko, en } = toCatalogs([row, another, row], [{ ...row, title: 'Mathematics', department: 'Mathematical Sciences' }], numbers, 7);
	assert.equal(ko.data.length, 2);
	assert.deepEqual(ko.data[0], {
		code: 'MTH204', group: '01', dept: 5, title: '수학', type: '전공', prof: ['김이름', '이이름'],
		credit: 3, cap: 40, where: '104-E101 (제2공학관)', time: [{ date: 2, sh: 13, sm: 0, eh: 14, em: 15 }]
	});
	assert.equal(en.data[0].title, 'Mathematics');
	assert.equal(en.data[1].title, '수학');
	assert.equal(en.deptMap[5], 'Mathematical Sciences');
	assert.throws(() => toCatalogs([row, { ...row, meeting: '' }], [], {}, 1), /Conflicting/);
});

test('UNIST finds the building even with a wing or special notation', () => {
	assert.deepEqual(building('110-N106-1 (Engineering Building 4)'), { code: '110', room: 'N106-1' });
	assert.deepEqual(building('108-318(G) (자연과학관)'), { code: '108', room: '318(G)' });
	assert.deepEqual(building('104동 E101호'), { code: '104', room: 'E101' });
	assert.deepEqual(building('(F)112-I101'), { code: '112', room: 'I101' });
	assert.equal(shortPlace(fullPlace('110-N106-1')), '110-N106-1');
	assert.equal(building('AIP'), null);
	assert.equal(building('Online'), null);
});

test('UNIST semester catalogs match across locales and map all numbered rooms', () => {
	for (const term of school.semesters.selectable) {
		const read = (locale: string): Catalog => JSON.parse(readFileSync(`static/unist/${locale}/result_${term}.json`, 'utf8'));
		const ko = read('ko'), en = read('en');
		assert.equal(ko.data.length, en.data.length);
		assert.equal(new Set(ko.data.map(({ code, group }) => code + '/' + group)).size, ko.data.length);
		assert.ok(ko.data.length > 0);
		for (const [i, row] of ko.data.entries()) {
			for (const key of ['code', 'group', 'dept', 'credit', 'time'] as const) assert.deepEqual(row[key], en.data[i][key]);
			assert.ok(school.types.ko.includes(row.type!));
			assert.ok(school.types.en.includes(en.data[i].type!));
			for (const room of row.where?.split('\n') ?? []) {
				if (/\d{3}-/.test(room)) assert.ok(placesOf(room, school, campus).length, room);
			}
			assert.deepEqual(placesOf(row.where, school, campus), placesOf(en.data[i].where, school, campus));
		}
	}
});
