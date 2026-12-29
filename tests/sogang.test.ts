import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parseProfessors, parseRooms, parseTimes, toCatalogs, toRow, yearsOf, type Row } from '../crawler/sogang.ts';
import { lectureKey } from '../src/lib/core/lectures.ts';
import { filterLectures } from '../src/lib/core/catalog.ts';
import type { Catalog } from '../src/lib/core/types.ts';
import campus from '../src/schools/sogang/campus.ts';
import school from '../src/schools/sogang/index.ts';
import { building, buildingName, BUILDINGS, fullPlace, shortPlace } from '../src/schools/sogang/places.ts';
import { shortDept, shortType } from '../src/schools/sogang/short.ts';

const row = (fields: Partial<Row>): Row => ({
	학과: '수학과', 과목번호: 'MAT1001', 분반: '01', 과목명: '미분적분학', 학점: '3.0', '수업시간/강의실': '', 교수진: '', 권장학년: '1학년', ...fields
});
const catalogOf = (locale: string, term: string): Catalog => JSON.parse(readFileSync(`static/sogang/${locale}/result_${term}.json`, 'utf8'));

test('keeps the columns it needs, without phone numbers and mail addresses', () => {
	assert.deepEqual(toRow({ ...row({ 과목명: '글쓰기 02-000-0000 name@example.com' }), 비고: '문의 000-0000' }), row({ 과목명: '글쓰기  ' }));
	assert.deepEqual(toRow(row({ '수업시간/강의실': '월 09:00~10:15 [J118]' })), row({ '수업시간/강의실': '월 09:00~10:15 [J118]' }));
	assert.throws(() => toRow({ 학과: '수학과' }), /과목번호/);
});

test('reads times in the order of the week, on weekends too', () => {
	assert.deepEqual(parseTimes('화,목 12:00~13:15 [J118]'), [{ date: 1, sh: 12, sm: 0, eh: 13, em: 15 }, { date: 3, sh: 12, sm: 0, eh: 13, em: 15 }]);
	assert.deepEqual(parseTimes('일 09:00~11:45 / 금 19:30~21:30 / 토 10:00~17:40'), [
		{ date: 4, sh: 19, sm: 30, eh: 21, em: 30 }, { date: 5, sh: 10, sm: 0, eh: 17, em: 40 }, { date: 6, sh: 9, sm: 0, eh: 11, em: 45 }
	]);
	assert.equal(parseTimes('월,화,수,목,금 09:00~12:50 [K201]').length, 5);
	assert.deepEqual([parseTimes(''), parseTimes('[R912]')], [[], []]);
});

test('reads rooms, professors and years', () => {
	assert.equal(parseRooms('월 09:00~10:15 [J118] / 수 09:00~10:15 [DB101] / 금 09:00~10:15 [J118]', 'ko'), '정하상관 J118\n다산관 DB101');
	assert.equal(parseRooms('월 09:00~10:15 [J118] / 수 09:00~10:15 [PA201]', 'en'), 'Jeong Hasang Hall J118\n금호아시아나 바오로 경영관 PA201');
	assert.deepEqual([parseRooms('수 18:00~18:50', 'ko'), parseRooms('수 18:00~18:50 [ZZ101]', 'ko')], [null, 'ZZ101']);
	assert.deepEqual(['홍길동, 김철수', 'Hong, Gil Dong', ''].map(parseProfessors), [['홍길동', '김철수'], ['Hong, Gil Dong'], []]);
	assert.deepEqual(['1학년', '2-4학년', ''].map((years) => yearsOf(years, 'en')), ['1st year', '2nd–4th year', '']);
	assert.deepEqual(['1학년', '2-4학년'].map((years) => shortType(yearsOf(years, 'ko'))), ['1학년', '2-4년']);
});

test('makes a catalog in each language with the same sections', () => {
	const numbers = { 화학과: 7 };
	const { ko, en } = toCatalogs([
		row({ '수업시간/강의실': '화 13:30~14:45 [K201]', 교수진: '홍길동' }),
		row({ 학과: '화학과', 과목번호: 'CHM4001', 과목명: '현장  실습', 학점: '', 권장학년: '' })
	], numbers, 5);
	assert.deepEqual(numbers, { 화학과: 7, 수학과: 8 });
	const time = [{ date: 1, sh: 13, sm: 30, eh: 14, em: 45 }];
	assert.deepEqual(ko, {
		data: [
			{ title: '미분적분학', type: '1학년', code: 'MAT1001', group: '01', dept: 8, prof: ['홍길동'], where: '김대건관 K201', time, credit: 3 },
			{ title: '현장 실습', code: 'CHM4001', group: '01', dept: 7, where: null, time: [], credit: 0 }
		],
		version: 5,
		deptMap: { 7: '화학과', 8: '수학과' }
	});
	assert.deepEqual(en, { ...ko, data: [{ ...ko.data[0], type: '1st year', where: 'Kim Daegon Hall K201' }, ko.data[1]] });
});

test('reads and shortens places in both languages', () => {
	const cases: [where: string, code: string, room: string, short: string][] = [
		['정하상관 J118', 'J', '118', 'J118'],
		['Jeong Hasang Hall J118', 'J', '118', 'J118'],
		['다산관 DB101', 'D', 'B101', 'DB101'],
		['다산관 D303A', 'D', '303A', 'D303A'],
		['리치별관 RA406B', 'RA', '406B', 'RA406B'],
		['금호아시아나 바오로 경영관 PA201', 'PA', '201', 'PA201'],
		['정하상관 118호', 'J', '118', 'J118'],
		['J관 118호', 'J', '118', 'J118'],
		['j 118', 'J', '118', 'J118'],
		['메리홀', 'M', '', '메리홀'],
		['로욜라 도서관 201', '도서관', '201', '로욜라 도서관 201']
	];
	for (const [where, code, room, short] of cases) {
		assert.deepEqual([building(where), shortPlace(where), fullPlace(where)], [{ code, room }, short, where]);
		assert.deepEqual(building(short), { code, room }, short);
	}
	for (const where of ['', 'Room 101', 'ZZ101', '3시 카페', '메리홀딩스 101', 'J']) assert.deepEqual([building(where), shortPlace(where)], [null, where]);
	assert.deepEqual([buildingName('J', 'ko'), buildingName('J', 'en'), buildingName('도서관', 'ko'), buildingName('도서관', 'en')], ['J관', 'J', '도서관', 'Library']);
});

test('every room is in a building on the map, which has the same names', () => {
	assert.deepEqual(campus.buildings.flatMap(({ code }) => code ?? []).sort(), Object.keys(BUILDINGS).sort());
	for (const [code, [ko, en] = []] of Object.entries(campus.names)) assert.deepEqual([ko, en], [BUILDINGS[code].ko, BUILDINGS[code].en ?? BUILDINGS[code].ko]);
	for (const locale of ['ko', 'en']) {
		const rooms = catalogOf(locale, '2026_3').data.flatMap(({ where }) => where?.split('\n') ?? []);
		assert.ok(rooms.length > 1200);
		assert.deepEqual(rooms.filter((room) => !building(room)?.room || !/^[A-Z]+\d/.test(shortPlace(room))), []);
	}
});

test('the catalogs have each course once, with what the filters offer', () => {
	for (const term of school.semesters.selectable) {
		for (const locale of ['ko', 'en'] as const) {
			const { data, deptMap } = catalogOf(locale, term);
			assert.equal(new Set(data.map(lectureKey)).size, data.length);
			assert.deepEqual(data.filter(({ type = '' }) => !school.types[locale].some((year) => school.isType!(type, year))), []);
			assert.deepEqual(Object.values(deptMap).filter((name) => shortDept(name).length > 5), []);
		}
	}
	assert.deepEqual(['컴퓨터공학과', '수학과', '공공인재 연계전공', '물리학과'].map(shortDept), ['컴공', '수학', '공공인재', '물리']);
});

test('a year in the filter finds every course that is recommended for it', () => {
	const found = (year: string, locale: 'ko' | 'en') => {
		const lectures = filterLectures(catalogOf(locale, '2026_3').data, { type: year }, school);
		return [...new Set(lectures.map(({ type }) => type))].sort();
	};
	assert.deepEqual(school.types.ko.map((year) => found(year, 'ko')), [
		['1-2학년', '1-3학년', '1-4학년', '1학년'],
		['1-2학년', '1-3학년', '1-4학년', '2-3학년', '2-4학년', '2학년'],
		['1-3학년', '1-4학년', '2-3학년', '2-4학년', '3-4학년', '3학년'],
		['1-4학년', '2-4학년', '3-4학년', '4학년']
	]);
	assert.deepEqual(school.types.en.map((year) => found(year, 'en').length), [4, 6, 6, 4]);
	assert.equal(school.isType!('', '1학년'), false);
});
