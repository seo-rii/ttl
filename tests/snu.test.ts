import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parseRooms, parseTimes, toCatalogs } from '../crawler/snu.ts';
import type { Catalog } from '../src/lib/core/types.ts';
import campus from '../src/schools/snu/campus.ts';
import { building } from '../src/schools/snu/places.ts';
import { shortDept } from '../src/schools/snu/short.ts';

const row = (type: string, college: string, dept: string, code: string, group: string, title: string, topic: string, time: string, room: string, prof: string, seats: string, applied: string, state = '설강') =>
	[type, college, dept, '학사', '1학년', code, group, title, topic, '3', '3', '0', time, '', room, prof, '1', '1', '0', seats, applied, '', '한국어', state];

test('reads the times and rooms of every meeting', () => {
	assert.deepEqual(parseTimes('월(10:30~12:20)/토(09:00~09:50)'), [
		{ date: 0, sh: 10, sm: 30, eh: 12, em: 20 }, { date: 5, sh: 9, sm: 0, eh: 9, em: 50 }
	]);
	assert.deepEqual(parseTimes(''), []);
	assert.equal(parseRooms('26-B101(무선랜제공)/26-B101(무선랜제공)', 'ko'), '26-B101');
	assert.equal(parseRooms('83-305/83-505', 'ko'), '83-305\n83-505');
	assert.equal(parseRooms('/', 'ko'), null);
	assert.equal(parseRooms('#17--108', 'ko'), '연건 17-108');
	assert.equal(parseRooms('*102-102-218', 'en'), 'Pyeongchang 102-102-218');
});

test('makes a catalog in each language with the same departments', () => {
	const numbers = { 국어국문학과: 7 };
	const { ko, en } = toCatalogs({
		ko: [
			row('전선', '공과대학', '컴퓨터공학부', 'M1522.000900', '001', '자료구조', '', '월(11:00~12:15)', '301-118(무선랜제공)', '홍길동', '60 (40)', '12'),
			row('교양', '학부대학', '', 'L0440.000100', '014', '대학 글쓰기 1', '과학', '', '', '', '20 (20)', '0'),
			row('논문', '공과대학', '컴퓨터공학부', '4190.803', '001', '대학원논문연구', '', '', '', '홍길동', '10 (10)', '1'),
			row('전선', '공과대학', '컴퓨터공학부', '4190.999', '001', '폐강 과목', '', '', '', '', '10 (10)', '0', '폐강대상')
		],
		en: [
			row('Elective Subject for Major', 'College of Engineering', 'Computer Science and Engineering', 'M1522.000900', '001', 'Data Structure', '', 'x', 'x', 'Hong', '60 (40)', '12', 'x')
		]
	}, numbers, 5);
	assert.deepEqual(numbers, { 국어국문학과: 7, 컴퓨터공학부: 8, 학부대학: 9 });
	assert.deepEqual(ko, {
		data: [
			{
				title: '자료구조', type: '전선', code: 'M1522.000900', group: '001', dept: 8, prof: ['홍길동'], where: '301-118',
				time: [{ date: 0, sh: 11, sm: 0, eh: 12, em: 15 }], credit: 3, cap: 60, reg: 12
			},
			{ title: '대학 글쓰기 1: 과학', type: '교양', code: 'L0440.000100', group: '014', dept: 9, where: null, time: [], credit: 3, cap: 20, reg: 0 }
		],
		version: 5,
		deptMap: { 8: '컴퓨터공학부', 9: '학부대학' }
	});
	assert.deepEqual([en.data[0].dept, en.data[0].time, en.deptMap], [8, ko.data[0].time, { 8: 'Computer Science and Engineering' }]);
});

test('reads the building of a room', () => {
	const cases: [string, string, string][] = [
		['26-B101', '26', 'B101'], ['15-1-102', '15-1', '102'], ['5-107-1', '5', '107-1'], ['500-B-426', '500', 'B-426'],
		['200-1043A', '200', '1043A'], ['25-1-515A', '25-1', '515A'], ['26동 B101호', '26', 'B101'], ['301 118', '301', '118']
	];
	for (const [where, code, room] of cases) assert.deepEqual(building(where), { code, room }, where);
	for (const where of ['연건 17-108', '3시 카페', '2 people', '']) assert.equal(building(where), null, where);
});

test('nearly every room of the main campus is on the map', () => {
	const drawn = new Set([...campus.buildings.map(({ code }) => code), ...Object.keys(campus.within ?? {})]);
	for (const term of ['2026_2', '2026_3', '2026_4', '2027_1']) {
		const { data }: Catalog = JSON.parse(readFileSync(`static/snu/ko/result_${term}.json`, 'utf8'));
		const rooms = data.flatMap(({ where }) => where?.split('\n') ?? []).filter((room) => !/^(연건|평창)/.test(room));
		const missing = rooms.filter((room) => !drawn.has(building(room)?.code));
		assert.ok(missing.length / rooms.length < 0.02, `${missing.length} of ${rooms.length}`);
	}
});

test('department names stay short', () => {
	assert.deepEqual(['컴퓨터공학부', '수리과학부', '철학과', '화학부', '학부대학', '협동과정 인공지능전공'].map(shortDept), ['컴공', '수리', '철학', '화학', '학부', '인공지능']);
	for (const term of ['2026_2', '2026_3', '2026_4']) {
		const { deptMap }: Catalog = JSON.parse(readFileSync(`static/snu/ko/result_${term}.json`, 'utf8'));
		assert.deepEqual(Object.values(deptMap).filter((name) => shortDept(name).length > 4), []);
	}
});
