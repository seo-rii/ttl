import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { departmentName, parseRooms, parseTeacher, parseTimes, toCatalogs, toRow, type Departments, type Row } from '../crawler/pusan.ts';
import type { Catalog } from '../src/lib/core/types.ts';
import campus from '../src/schools/pusan/campus.ts';
import { BUILDINGS, building, fullPlace, shortPlace } from '../src/schools/pusan/places.ts';
import pusan from '../src/schools/pusan/index.ts';
import { shortDept, shortType } from '../src/schools/pusan/short.ts';

const slot = (date: number, sh: number, sm: number, eh: number, em: number) => ({ date, sh, sm, eh, em });

const row = (changes: Partial<Row>): Row => ({
	SUBJ_NO: 'AB1000001', CLASS_NO: '001', SUBJ_NM: '물체의  운동', SUBJ_ENG_NM: 'MOTION', SUBJ_GCD_NM: '전공필수', SUBJ_GCD_ENG_NM: 'Required Major Course',
	COURSE_COLL_GRAD_GCD: '0001', MNG_DEPT_NM: '물리학과<br/>(전화)', CRDT: '3', LECAPPLY_LIMIT_INWON_CNT: 30, PROF_NM: '홍길동 외 1명', PROF_ENG_NM: 'Hong,GildongOther 1',
	TIMETABLE_SUMMARY_INFO: '월 09:00(75) 308-204,<br/> 수 09:00(75) 308-204', ...changes
});

const catalogs = ['2026_2', '2026_3', '2026_4'].map((term) => ({
	term,
	ko: JSON.parse(readFileSync(`static/pusan/ko/result_${term}.json`, 'utf8')) as Catalog,
	en: JSON.parse(readFileSync(`static/pusan/en/result_${term}.json`, 'utf8')) as Catalog
}));

test('keeps neither telephone nor staff numbers of what the list has', () => {
	const kept = toRow({ ...row({}), MNG_DEPT_NM: '물리학과<br/>(051-000-0000)', PROF_NO: '000000', REMARK: '문의 000-0000' });
	assert.deepEqual(kept, row({ MNG_DEPT_NM: '물리학과' }));
});

test('reads times with a length or an end', () => {
	assert.deepEqual(parseTimes('월 09:00(75) 306-204,<br/> 수 10:30(75) 306-204'), [slot(0, 9, 0, 10, 15), slot(2, 10, 30, 11, 45)]);
	assert.deepEqual(parseTimes('금 14:00-17:00 양산Y15-314'), [slot(4, 14, 0, 17, 0)]);
	assert.deepEqual(parseTimes('화 10:00-13:00 601-242,<br/> ,<br/> 월 10:00-13:00 601-242'), [slot(0, 10, 0, 13, 0), slot(1, 10, 0, 13, 0)]);
	assert.deepEqual(parseTimes('월 20:30(50) 303-108,<br/> 월 20:30(50) 303-116'), [slot(0, 20, 30, 21, 20)]);
	assert.deepEqual(parseTimes('토 사이버수업,<br/> 목 13:30(50)(외부)병원실습'), [slot(3, 13, 30, 14, 20)]);
	for (const none of [null, '', '토 사이버수업']) assert.deepEqual(parseTimes(none), []);
	assert.throws(() => parseTimes('월 3교시 306-204'));
});

test('reads the rooms, with the online part last', () => {
	const time = '토 사이버수업,<br/> 월 09:00(75) 306-204,<br/> 수 09:00(75) 306-204,<br/> 금 14:00-17:00 양산Y15-314';
	assert.equal(parseRooms(time, 'ko'), '306-204\n양산Y15-314\n사이버수업');
	assert.equal(parseRooms(time, 'en'), '306-204 (Humanities Building)\nYangsan Y15-314\nOnline');
	assert.equal(parseRooms('월 09:00-18:00(외부)병원실습', 'ko'), '병원실습 (외부)');
	assert.equal(parseRooms('월 09:00-18:00(외부)병원실습', 'en'), 'Hospital (off campus)');
	assert.equal(parseRooms('토 13:00(50)(외부)https://plato.pusan.ac.kr/', 'ko'), 'plato.pusan.ac.kr (외부)');
	assert.equal(parseRooms('토 13:00(50)(외부)https://app.pulle양산Yca밀양Mpus.co밀양M/login/pusan', 'en'), 'Off campus');
	assert.equal(parseRooms('', 'ko'), null);
});

test('reads teachers and departments', () => {
	assert.deepEqual(parseTeacher({ PROF_NM: '정현우 외 3명', PROF_ENG_NM: '정현우Other 3' }, 'en'), ['정현우 and 3 others']);
	assert.deepEqual(parseTeacher({ PROF_NM: '정현우 외 3명', PROF_ENG_NM: null }, 'ko'), ['정현우 외 3명']);
	assert.equal(parseTeacher({ PROF_NM: null, PROF_ENG_NM: null }, 'en'), undefined);
	assert.deepEqual(['현악.성악전공<br/>(전화)', '자유전공학부', null].map(departmentName), ['현악·성악전공', '자유전공학부', '미지정']);
});

test('makes a catalog in each language', () => {
	const departments: Departments = { 수학과: { number: 7, en: 'Mathematics' } };
	const graduate = row({ SUBJ_NO: 'AA1000001', COURSE_COLL_GRAD_GCD: '0002' });
	const leap = row({ SUBJ_NO: 'AB2000001', SUBJ_ENG_NM: null, MNG_DEPT_NM: '수학과', TIMETABLE_SUMMARY_INFO: null, PROF_NM: null, PROF_ENG_NM: null, LECAPPLY_LIMIT_INWON_CNT: 0 });
	const { ko, en } = toCatalogs([{ rows: [row({}), graduate, row({})] }, { rows: [leap], leap: true }], departments, 5);
	assert.deepEqual(departments, { 수학과: { number: 7, en: 'Mathematics' }, 물리학과: { number: 8, en: '물리학과' } });
	const time = [slot(0, 9, 0, 10, 15), slot(2, 9, 0, 10, 15)];
	assert.deepEqual(ko, {
		data: [
			{ title: '물체의 운동', type: '전공필수', code: 'AB1000001', group: '001', dept: 8, prof: ['홍길동 외 1명'], where: '308-204', time, credit: 3, cap: 30 },
			{ title: '물체의 운동', type: '전공필수 (도약수업)', code: 'AB2000001', group: '001', dept: 7, where: null, time: [], credit: 3 }
		],
		version: 5,
		deptMap: { 7: '수학과', 8: '물리학과' }
	});
	assert.deepEqual([en.data[0].title, en.data[0].prof, en.data[0].where], ['MOTION', ['Hong, Gildong and 1 other'], '308-204 (Physics Building 1)']);
	assert.deepEqual([en.data[1].title, en.data[1].type], ['물체의 운동', 'Required Major Course (Doyak session)']);
});

test('reads and shortens a place', () => {
	const cases: [where: string, code: string, room: string, short: string, full: string][] = [
		['306-204', '306', '204', '306-204', '306-204 (인문관)'],
		['206-11301-1', '206', '11301-1', '206-11301-1', '206-11301-1 (제11공학관)'],
		['703-1-101', '703', '1-101', '703-1-101', '703-1-101 (미술관)'],
		['303-B103', '303', 'B103', '303-B103', '303-B103 (기계관)'],
		['516-L(B)101', '516', 'L(B)101', '516-L(B)101', '516-L(B)101 (경제통상관)'],
		['306-204 (Humanities Building)', '306', '204', '306-204', '306-204 (Humanities Building)'],
		['인문관 204호', '306', '204', '인문관 204호', '인문관 204호'],
		['제6공학관 101', '201', '101', '제6공학관 101', '제6공학관 101'],
		['306동 204호', '306', '204', '306동 204호', '306동 204호'],
		['인문관', '306', '', '인문관', '인문관']
	];
	for (const [where, code, room, short, full] of cases) {
		assert.deepEqual(building(where), { code, room }, where);
		assert.equal(shortPlace(where), short);
		assert.equal(fullPlace(where), full);
		assert.deepEqual([building(full), shortPlace(full), fullPlace(full)], [{ code, room }, short, full]);
	}
	for (const where of ['양산Y15-314', '밀양M03-3545', '사이버수업', '병원실습 (외부)', '999-101', '1000-101', '인문관 앞', '']) assert.equal(building(where), null, where);
	assert.equal(fullPlace('양산Y15-314\n사이버수업'), '양산Y15-314 (첨단의생명융합센터)\n사이버수업');
});

test('the map has every building of the catalogs, under the same names', () => {
	const drawn = campus.buildings.map(({ code }) => code).filter(Boolean);
	assert.deepEqual([...drawn].sort(), Object.keys(BUILDINGS).sort());
	assert.deepEqual(campus.names, BUILDINGS);
	const others = /^(?:양산Y|밀양M|Yangsan Y|Miryang M|사이버수업$|Online$|외부$|Off campus$)|\((?:외부|off campus)\)$/;
	for (const { term, ko, en } of catalogs) {
		for (const { data } of [ko, en]) {
			const rooms = data.flatMap(({ where }) => where?.split('\n') ?? []);
			assert.deepEqual(rooms.filter((room) => !building(room) && !others.test(room)), [], term);
		}
	}
});

test('the catalogs are complete, and have no telephone numbers or addresses', () => {
	for (const { term, ko, en } of catalogs) {
		const sections = [ko, en].map(({ data }) => data.map(({ code, group }) => `${code}-${group}`));
		assert.deepEqual(sections[1], sections[0]);
		assert.equal(new Set(sections[0]).size, ko.data.length);
		for (const text of [ko, en].map((catalog) => JSON.stringify(catalog))) assert.doesNotMatch(text, /\d{2,3}[-|)]\d{3,4}-\d{4}|@[a-z]|<br|undefined/, term);
	}
	assert.ok(catalogs[1].ko.data.length > 4000);
	for (const term of pusan.semesters.selectable) assert.ok(existsSync(`static/pusan/ko/result_${term}.json`));
});

test('types can be filtered, and names stay short', () => {
	for (const { ko, en } of catalogs) {
		for (const { type = '' } of ko.data) assert.ok(pusan.types.ko.some((begin) => type.startsWith(begin)) && shortType(type).length === 2, type);
		for (const { type = '' } of en.data) assert.ok(pusan.types.en.some((begin) => type.startsWith(begin)) && shortType(type).length < 15, type);
		const short = Object.values(ko.deptMap).map(shortDept);
		assert.deepEqual(short.filter((name, i) => name.length < 2 || name.length > 5 || short.indexOf(name) !== i), []);
	}
	assert.deepEqual(['기계공학부', '전자공학전공', '국어교육과', '이차전지융합전공'].map(shortDept), ['기계', '전자', '국어교육', '이차전지']);
});
