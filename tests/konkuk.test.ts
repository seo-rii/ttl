import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { capitalised, parseRooms, parseTimes, parseTitle, toCatalogs, type Row } from '../crawler/konkuk.ts';
import type { Catalog } from '../src/lib/core/types.ts';
import campus from '../src/schools/konkuk/campus.ts';
import { BUILDINGS, building, buildingName, fullPlace, shortPlace } from '../src/schools/konkuk/places.ts';
import { shortDept, shortType } from '../src/schools/konkuk/short.ts';

const slot = (date: number, from: string, to: string) => {
	const [[sh, sm], [eh, em]] = [from, to].map((time) => time.split(':').map(Number));
	return { date, sh, sm, eh, em };
};
const catalogs = ['2026_2', '2026_3', '2026_4'].flatMap((term) => ['ko', 'en'].map((locale) =>
	({ name: `${locale} ${term}`, ...JSON.parse(readFileSync(new URL(`../static/konkuk/${locale}/result_${term}.json`, import.meta.url), 'utf8')) as Catalog })));

test('reads the periods of a semester, which are longer in the evening', () => {
	assert.deepEqual(parseTimes(' 화13-15(공A1510), 목13-15(공A1510)', false), [slot(1, '15:00', '16:30'), slot(3, '15:00', '16:30')]);
	assert.deepEqual(parseTimes(' 수09-12(산학214)', false), [slot(2, '13:00', '15:00')]);
	assert.deepEqual(parseTimes(' 목13-19(동L423)', false), [slot(3, '15:00', '19:00')]);
	assert.deepEqual(parseTimes(' 수20-21(온라인(녹화))(e-러닝)', false), [slot(2, '19:00', '20:30')]);
	assert.deepEqual(parseTimes(' 토23(예B101)', false), [slot(5, '21:15', '22:00')]);
	// Rooms with numbers like periods are not taken for some.
	assert.deepEqual(parseTimes(' 월01-02(수105-1), 월03(수106)', false), [slot(0, '9:00', '10:30')]);
	for (const none of ['', '(e-러닝)', ' 월24(공A101)']) assert.deepEqual(parseTimes(none, false), [], none);
});

test('reads the periods of an hour in a summer or winter term', () => {
	assert.deepEqual(parseTimes(' 월02-04(산학201), 금06-08(산학201)', true), [slot(0, '10:00', '13:00'), slot(4, '14:00', '17:00')]);
	assert.deepEqual(parseTimes(' 월10(산학201)', true), []);
});

test('reads the rooms, with the online part last', () => {
	assert.equal(parseRooms(' 화17-19(온라인(녹화)), 금15-18(새403)', 'ko'), '새403\ne-러닝');
	assert.equal(parseRooms(' 월16-18(공C487)(e-러닝), 수16-18(공C487)(e-러닝)', 'en'), '공C487 (Engineering Building)\ne-Learning');
	assert.equal(parseRooms(' 월13-15(중장비306), 수10-12(문305)', 'ko'), '중장비306\n문305');
	assert.equal(parseRooms('(e-러닝)', 'ko'), 'e-러닝');
	for (const none of ['', ' 월01-03(미배정)']) assert.equal(parseRooms(none, 'ko'), null);
});

test('reads the English title in the description of a course', () => {
	assert.equal(parseTitle('<th>영문교과목명</th>\n\t<td>ART &amp;  DESIGN</td><th>국문해설</th><td>설명</td>'), 'ART & DESIGN');
	assert.equal(parseTitle('등록된 교과해설 정보가 존재하지 않습니다.'), '');
	assert.deepEqual(['KOREAN LANGUAGE & LITERATURE', 'DEPARTMENT OF K-BEAUTY INDUSTRY FUSION', 'HUMAN ICT', 'Architecture Major'].map(capitalised), [
		'Korean Language & Literature', 'Department of K-Beauty Industry Fusion', 'Human ICT', 'Architecture Major'
	]);
});

test('makes a catalog in each language with the same departments', () => {
	const row = (haksu_id: string, sbjt_id: string, rest: Partial<Row>): Row =>
		({ haksu_id, sbjt_id, typl_nm: '물체의 운동', pobt_div_nm: '전필', open_sust_nm: '물리학과', pnt: 3, kor_nm: ' 홍길동, 김일', room_nm: ' 월01-03(이101)', ...rest });
	const online = row('XYZ20002', '0002', { typl_nm: ' 온라인 수업 ', pobt_div_nm: '기교', open_sust_nm: '상허교양대학', pnt: 1, kor_nm: ' 미배정', room_nm: '(e-러닝)' });
	const numbers = { 수학과: 7 };
	const { ko, en } = toCatalogs({
		units: [{ code: '1', name: '물리학과', name_en: 'SCHOOL OF PHYSICS' }], rows: [online, row('ABC10001', '0001', {}), row('ABC10001', '0001', {})]
	}, { ABC10001: 'MOTION', XYZ20002: '' }, false, numbers, 5);
	assert.deepEqual(numbers, { 수학과: 7, 물리학과: 8, 상허교양대학: 9 });
	const time = [slot(0, '9:00', '10:30')];
	assert.deepEqual(ko, {
		data: [
			{ title: '물체의 운동', type: '전공필수', code: 'ABC10001', group: '0001', dept: 8, prof: ['홍길동', '김일'], where: '이101', time, credit: 3 },
			{ title: '온라인 수업', type: '기초교양', code: 'XYZ20002', group: '0002', dept: 9, where: 'e-러닝', time: [], credit: 1 }
		],
		version: 5,
		deptMap: { 8: '물리학과', 9: '상허교양대학' }
	});
	assert.deepEqual(en.data.map(({ title, type, where }) => [title, type, where]), [
		['MOTION', 'Major Compulsory', '이101 (Science Building)'], ['온라인 수업', 'Basic General Education', 'e-Learning']
	]);
	assert.deepEqual(en.deptMap, { 8: 'School of Physics', 9: 'Sang-Huh College' });
});

test('reads and shortens a place', () => {
	const cases: [where: string, code: string, room: string, short: string, full: string][] = [
		['공A1510', '21', 'A1510', '공A1510', '공A1510 (공학관)'],
		['공C_B182', '21', 'C_B182', '공C_B182', '공C_B182 (공학관)'],
		['공예202-1', '공예', '202-1', '공예202-1', '공예202-1 (공예관)'],
		['공별205', '공별', '205', '공별205', '공별205 (공학관 별관)'],
		['신공B106', '22', 'B106', '신공B106', '신공B106 (신공학관)'],
		['종강101', '8', '101', '종강101', '종강101 (법학관)'],
		['산학322', '14', '322', '산학322', '산학322 (산학협동관)'],
		['사407', '4', '407', '사407', '사407 (교육과학관)'],
		['연구동103', '19', '연구동103', '연구동103', '연구동103 (인문학관)'],
		['성신201', '성신', '201', '성신201', '성신201 (성신재)'],
		['공A1510 (Engineering Building)', '21', 'A1510', '공A1510', '공A1510 (Engineering Building)'],
		['공학관 A1510호', '21', 'A1510', '공A1510', '공학관 A1510호'],
		['학생회관', '20', '', '학생회관', '학생회관']
	];
	for (const [where, code, room, short, full] of cases) {
		assert.deepEqual(building(where), { code, room }, where);
		assert.equal(shortPlace(where), short);
		assert.equal(fullPlace(where), full);
	}
	for (const other of ['e-러닝', 'e-Learning', '사물함', '이야기', '']) assert.equal(building(other), null, other);
	assert.equal(fullPlace('새403\ne-러닝'), '새403 (새천년관)\ne-러닝');
	assert.deepEqual([buildingName('18', 'ko'), buildingName('18', 'en'), buildingName('농', 'ko')], ['부동산학관', 'Real Estate', '생명과학관 부속동']);
});

test('every room of the catalogs has a building, and nearly all are on the map', () => {
	const codes = new Set(campus.buildings.flatMap(({ code }) => (code ? [code] : [])));
	assert.deepEqual(Object.keys(BUILDINGS).filter((code) => !codes.has(code)), []);
	for (const { name, data } of catalogs) {
		const rooms = data.flatMap(({ where }) => where?.split('\n') ?? []).filter((line) => !/^e-/.test(line));
		assert.deepEqual(rooms.filter((line) => !building(line)), [], name);
		assert.deepEqual([...new Set(rooms.map((line) => building(line)!.code).filter((code) => !codes.has(code)))].filter((code) => !['공별', '농'].includes(code)), [], name);
	}
});

test('departments and types stay short, and each its own', () => {
	for (const { name, deptMap, data } of catalogs.filter(({ name }) => name.startsWith('ko'))) {
		const short = Object.values(deptMap).map(shortDept);
		assert.deepEqual(short.filter((text, i) => text.length < 2 || text.length > 5 || short.indexOf(text) !== i), [], name);
		assert.deepEqual([...new Set(data.map(({ type }) => shortType(type!)))].filter((text) => text.length !== 2), [], name);
	}
});
