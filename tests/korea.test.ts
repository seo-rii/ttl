import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parseProfessors, parseRooms, parseTimes, toCatalogs, untimed, type Row } from '../crawler/korea.ts';
import type { Catalog } from '../src/lib/core/types.ts';
import campus from '../src/schools/korea/campus.ts';
import { BUILDINGS, building, buildingName, fullPlace, shortPlace } from '../src/schools/korea/places.ts';
import { shortDept } from '../src/schools/korea/short.ts';

const row = (COUR_CD: string, COUR_CLS: string, COUR_NM: string, ISU_NM: string, DEPARTMENT: string, PROF_NM: string, TIME_ROOM: string, CREDIT = '3'): Row =>
	({ COUR_CD, COUR_CLS, COUR_NM, ISU_NM, DEPARTMENT, PROF_NM, TIME_ROOM, CREDIT });

test('reads periods as times', () => {
	assert.deepEqual(parseTimes('월(4) L-P 206호\r<br>수(5-7) ', '2026_3'), [
		{ date: 0, sh: 13, sm: 30, eh: 14, em: 45 }, { date: 2, sh: 15, sm: 0, eh: 18, em: 50 }
	]);
	assert.deepEqual(parseTimes('토(0) 교육관 407호<br>일(0-1) ', '2026_3'), [
		{ date: 5, sh: 8, sm: 0, eh: 8, em: 50 }, { date: 6, sh: 8, sm: 0, eh: 10, em: 15 }
	]);
	assert.equal(parseTimes('금(4-6) 신공학관 B103호\r<br>금(4-6) 신공학관 B113호-전산실습실', '2026_3').length, 1);
	for (const none of ['', ' ', '미정 ', '화 <br>목 ', '미정(5-7) 공학관 335호']) assert.deepEqual(parseTimes(none, '2026_3'), [], none);
});

test('gives no hours to the periods that the university has none for', () => {
	assert.deepEqual(parseTimes('수(11) 하나과학관 307호', '2026_3'), []);
	assert.deepEqual(parseTimes('화(10-12) ', '2026_3'), [{ date: 1, sh: 21, sm: 0, eh: 21, em: 50 }]);
	assert.deepEqual(['수(11) 하나과학관 307호', '화(10-12) ', '화(9-10) ', '미정 '].map((text) => untimed(text, '2026_3')), [true, true, false, false]);
});

test('has periods of 50 minutes for the seasonal classes', () => {
	const clock = (text: string, term: string) => parseTimes(text, term).map(({ date, sh, sm, eh, em }) => `${date} ${sh}:${sm}-${eh}:${em}`);
	assert.deepEqual(clock('월(1-3) L-P 432호<br>화(1-3) L-P 432호', '2026_4'), ['0 9:0-11:50', '1 9:0-11:50']);
	assert.deepEqual(clock('월(5-8) <br>수(8) ', '2026_2'), ['0 13:0-16:50', '2 16:0-16:50']);
	assert.deepEqual(clock('월(1-3) L-P 432호', '2027_1'), ['0 9:0-13:15'], 'and only for those');
	assert.deepEqual(clock('월(0) <br>화(9-10) <br>미정(1-4) ', '2026_4'), [], 'the notices have eight');
	assert.deepEqual(['월(8) ', '화(8-9) '].map((text) => untimed(text, '2026_4')), [false, true]);
});

test('a seasonal course of 3 credits has about 45 hours in its 16 days', () => {
	for (const term of ['2026_2', '2026_4']) {
		const { data }: Catalog = JSON.parse(readFileSync(`static/korea/ko/result_${term}.json`, 'utf8'));
		// Languages have more, on five days, and some courses with exercises have four periods a day.
		const taught = data.filter(({ credit, time }) => credit === 3 && time.length === 4);
		const lessons = taught.map(({ time }) => time.reduce((sum, { sh, eh }) => sum + eh - sh + 1, 0) * 4);
		assert.ok(taught.length > 50 && lessons.every((count) => count === 48 || count === 64), String([...new Set(lessons)]));
		assert.ok(lessons.filter((count) => count === 48).length > lessons.length * 0.7);
	}
});

test('reads the rooms of every meeting', () => {
	assert.equal(parseRooms('월(4) L-P 206호\r<br>수(4) L-P 206호', 'ko'), 'L-P 206호');
	assert.equal(parseRooms('월(4) 국제관423<br>수(4) 생명과학관(동관)101호<br>목(1) 신공학관B112호', 'ko'), '국제관 423\n생명과학관(동관) 101호\n신공학관 B112호');
	assert.equal(parseRooms('목(3) 하나과학관 지하 125호<br>금(3) 신공학관 106호(실험실)', 'en'), '252-B125\n253-106');
	assert.equal(parseRooms('미정(5-7) 생명과학관(서관) 335호', 'en'), '208-335');
	assert.equal(parseRooms('화(1-2) ', 'ko'), null);
});

test('tells professors from the parts of a name', () => {
	assert.deepEqual(parseProfessors('김일,이이, <br>박삼,김일'), ['김일', '이이', '박삼']);
	assert.deepEqual(parseProfessors('Kim, Il,LEE I\rPark Sam'), ['Kim, Il', 'LEE I', 'Park Sam']);
});

test('makes a catalog in each language with the same departments', () => {
	const numbers = { 경영학과: 7 };
	const { ko, en } = toCatalogs({
		ko: [
			row('COSE101', '01', '컴퓨터프로그래밍', '전공필수', '컴퓨터학과', '홍길동', '월(2) 정보통신관 205호<br>수(2) 정보통신관 205호'),
			row('GEKS008', '00', '1학년세미나', '교양', '학부대학', '', '미정 ', '1')
		],
		en: [
			row('COSE101', '01', 'COMPUTER PROGRAMMING', 'Major Required', 'Department of Computer Science and Engineering', 'hong,gil dong', 'Mon(2) 251-205')
		]
	}, numbers, 5, '2026_3');
	assert.deepEqual(numbers, { 경영학과: 7, 컴퓨터학과: 8, 학부대학: 9 });
	const time = [{ date: 0, sh: 10, sm: 30, eh: 11, em: 45 }, { date: 2, sh: 10, sm: 30, eh: 11, em: 45 }];
	assert.deepEqual(ko, {
		data: [
			{ title: '컴퓨터프로그래밍', type: '전공필수', code: 'COSE101', group: '01', dept: 8, prof: ['홍길동'], where: '정보통신관 205호', time, credit: 3 },
			{ title: '1학년세미나', type: '교양', code: 'GEKS008', group: '00', dept: 9, where: null, time: [], credit: 1 }
		],
		version: 5,
		deptMap: { 8: '컴퓨터학과', 9: '학부대학' }
	});
	assert.deepEqual(en.data[0], {
		title: 'COMPUTER PROGRAMMING', type: 'Major Required', code: 'COSE101', group: '01', dept: 8, prof: ['hong,gil dong'], where: '251-205', time, credit: 3
	});
	assert.deepEqual([en.data[1].title, en.deptMap[9]], ['1학년세미나', '학부대학']);
});

test('reads and shortens a place', () => {
	const cases: [string, string, string, string, string][] = [
		['L-P 206호', '142', '206', 'L-P 206', 'LG-POSCO경영관 206호'],
		['현차관 B204호', '151', 'B204', '현차관 B204', '현대자동차경영관 B204호'],
		['생명과학관(서관) 201호', '208', '201', '생명서관 201', '생명과학관(서관) 201호'],
		['하나과학관 지하 125호', '252', 'B125', '하나과학관 B125', '하나과학관 지하 125호'],
		['신공학관 B109호-전산실습실', '253', 'B109', '신공학관 B109', '신공학관 B109호-전산실습실'],
		['SK미래관 4119', '152', '4119', 'SK미래관 4119', 'SK미래관 4119'],
		['국제관423', '138', '423', '국제관 423', '국제관 423'],
		['142-206', '142', '206', '142-206', '142-206 (LG-POSCO Hall)'],
		['142동 206호', '142', '206', '142-206', '142동 206호 (LG-POSCO Hall)']
	];
	for (const [where, code, room, short, full] of cases) {
		assert.deepEqual(building(where), { code, room }, where);
		assert.equal(shortPlace(where), short);
		assert.equal(fullPlace(where), full);
		assert.deepEqual([building(full), shortPlace(full), fullPlace(full)], [{ code, room }, short, full]);
	}
	for (const where of ['공학관련 모임', '3시 카페', '251 people', '999-101', '']) assert.equal(building(where), null, where);
	assert.deepEqual([buildingName('142', 'ko'), buildingName('142', 'en'), buildingName('240', 'ko')], ['L-P', '142', '공학관']);
});

test('every room is in a building on the map, which has the same names', () => {
	const drawn = new Set([...campus.buildings.map(({ code }) => code), ...Object.keys(campus.within ?? {})]);
	for (const locale of ['ko', 'en']) {
		const rooms = ['2026_2', '2026_3', '2026_4'].flatMap((term) => {
			const { data }: Catalog = JSON.parse(readFileSync(`static/korea/${locale}/result_${term}.json`, 'utf8'));
			return data.flatMap(({ where }) => where?.split('\n') ?? []);
		});
		assert.ok(rooms.length > 2500);
		assert.deepEqual(rooms.filter((room) => !building(room)?.room || !drawn.has(building(room)?.code)), []);
	}
	assert.deepEqual([...drawn].filter(Boolean).sort(), Object.keys(BUILDINGS).sort());
	for (const [code, [ko, en] = []] of Object.entries(campus.names)) assert.deepEqual([ko, en], [BUILDINGS[code].ko, BUILDINGS[code].en]);
});

test('department names stay short', () => {
	assert.deepEqual(['컴퓨터학과', '경영학과', '교육학과', '전기전자공학부', '기후변화융합전공', 'GKS 융합전공'].map(shortDept), ['컴퓨터', '경영', '교육', '전전', '기후변화', 'GKS']);
	const { deptMap }: Catalog = JSON.parse(readFileSync('static/korea/ko/result_2026_3.json', 'utf8'));
	assert.deepEqual(Object.values(deptMap).filter((name) => shortDept(name).length > 5), []);
});
