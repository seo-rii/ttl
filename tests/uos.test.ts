import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { utils, write } from 'xlsx';
import { parsePosts, parseRooms, parseSheetLink, parseTimes, readRows, termOf, toCatalogs, type Row } from '../crawler/uos.ts';
import type { Catalog } from '../src/lib/core/types.ts';
import campus from '../src/schools/uos/campus.ts';
import { BUILDINGS, building, buildingName, fullPlace, shortPlace } from '../src/schools/uos/places.ts';
import { shortDept, shortType } from '../src/schools/uos/short.ts';

const catalogs = ['2026_2', '2026_3', '2026_4'].flatMap((term) => ['ko', 'en'].map((locale): Catalog => JSON.parse(readFileSync(`static/uos/${locale}/result_${term}.json`, 'utf8'))));

test('finds the lists on the board', () => {
	assert.deepEqual([
		'2026학년도 겨울 계절수업 학부 강의 시간표 안내(2026. 12. 14.기준) 수정', '2026학년도 2학기 학부 강의시간표 안내(2026.7.31.기준)',
		'2026학년도 여름 계절수업 학부 강의 시간표 안내(2026.5.18.기준)', '2027학년도 1학기 학부 강의시간표 안내', '2025학년도 2학기 대학 학점교류생 강의시간표'
	].map(termOf), ['2026_4', '2026_3', '2026_2', '2027_1', null]);
	const post = (seq: number, title: string) => `<td><a href="javascript:fnView('1', '${seq}');">${title}</a></td>`;
	assert.deepEqual(parsePosts(post(105, '2026학년도 겨울 계절수업 학부 강의 시간표 안내') + post(99, '수강신청 안내')), [{ term: '2026_4', seq: '105' }]);
	const file = (number: number, name: string) => `<a href="/common/board-download.do?listId=CA2&amp;seq=105&amp;fSeq=${number}">\n${name}\n</a>`;
	assert.deepEqual(parseSheetLink(file(2, '수업시간 및 학부과 안내.pdf') + file(3, '수강강좌 목록_20261214(겨울계절).xlsx')), { url: '/common/board-download.do?listId=CA2&seq=105&fSeq=3', type: 'xlsx' });
	assert.equal(parseSheetLink(file(2, '수업시간 및 학부과 안내.pdf')), null);
});

test('reads the columns by their headings', () => {
	const headings = ['NO.', '학부(과)', '교과구분', '세부영역', '교과번호', '분반', '교과목명', '학년', '학점', '주야', '강의유형', '수업시간(강의실)', '전체\n수강정원'];
	const book = utils.book_new();
	utils.book_append_sheet(book, utils.aoa_to_sheet([headings, [1, '수학과', '전공필수', '전공필수', '01234', '01', '해석학  Ⅰ ', 2, 3, '주간', '', '월[2,3,4]/33-301', 40], []]));
	const row: Row = { dept: '수학과', type: '전공필수', code: '01234', group: '01', title: '해석학 Ⅰ', credit: '3', time: '월[2,3,4]/33-301' };
	assert.deepEqual(readRows(write(book, { type: 'array', bookType: 'xlsx' })), [row]);

	const numbers = { 철학과: 4 };
	const { ko, en } = toCatalogs([row, { ...row, dept: '창업학', type: 'ROTC', group: '02', time: '' }], numbers, 5);
	assert.deepEqual(numbers, { 철학과: 4, 수학과: 5, 창업학: 6 });
	const time = [{ date: 0, sh: 10, sm: 0, eh: 12, em: 50 }];
	assert.deepEqual(ko, {
		data: [
			{ title: '해석학 Ⅰ', type: '전공필수', code: '01234', group: '01', dept: 5, where: '33-301', time, credit: 3 },
			{ title: '해석학 Ⅰ', type: 'ROTC', code: '01234', group: '02', dept: 6, where: null, time: [], credit: 3 }
		],
		version: 5,
		deptMap: { 5: '수학과', 6: '창업학' }
	});
	assert.deepEqual([en.data[0].type, en.data[0].where, en.deptMap], ['Major Required', '33-301 (Mirae Hall)', { 5: 'Department of Mathematics', 6: '창업학' }]);
	assert.throws(() => readRows(write((() => { const other = utils.book_new(); utils.book_append_sheet(other, utils.aoa_to_sheet([['a']])); return other; })(), { type: 'array', bookType: 'xlsx' })), /columns/);
});

test('reads periods as times', () => {
	const times = (text: string) => parseTimes(text).map(({ date, sh, sm, eh, em }) => [date, sh * 60 + sm, eh * 60 + em]);
	assert.deepEqual(times('목[7,8,9]/1-208'), [[3, 900, 1070]]);
	assert.deepEqual(times('화[5,6]/11-501,2,금[1,2]/39-B127'), [[1, 780, 890], [4, 540, 650]]);
	assert.deepEqual(times('화[2,3,4,6,7,8]/33-605'), [[1, 600, 770], [1, 840, 1010]]);
	// The 10th is the first of the evening, whose periods take 45 minutes.
	assert.deepEqual(times('수[9,10]/35-B108'), [[2, 1020, 1130]]);
	assert.deepEqual(times('월[10,11,12]/6-401'), [[0, 1080, 1220]]);
	assert.deepEqual(times('토[11,12,13,14,15]/3-301'), [[5, 1125, 1360]]);
	// The same hours in two rooms are one class.
	assert.deepEqual(times('월[2,3]/3-301,월[2,3]/3-302'), [[0, 600, 710]]);
	assert.deepEqual(times(''), []);
	assert.equal(parseRooms('화[5,6]/11-501,2,금[1,2]/39-B127,금[4]/39-B127', 'ko'), '11-501,2\n39-B127');
	assert.equal(parseRooms('화[5,6]/11-501,2', 'en'), '11-501,2 (Creative Innovation Building)');
	assert.equal(parseRooms('', 'ko'), null);
});

test('reads and shortens a place', () => {
	const cases: [where: string, code: string, room: string, short: string, full: string][] = [
		['1-208', '1', '208', '1-208', '1-208 (전농관)'],
		['33-B203', '33', 'B203', '33-B203', '33-B203 (미래관)'],
		['37-나601', '37', '나601', '37-나601', '37-나601 (100주년기념관)'],
		['3-211-1', '3', '211-1', '3-211-1', '3-211-1 (건설공학관)'],
		['15-125,26,27,28', '15', '125,26,27,28', '15-125,26,27,28', '15-125,26,27,28 (21세기관)'],
		['14-B113A', '14', 'B113A', '14-B113A', '14-B113A (과학기술관)'],
		['1-208 (Cheonnong Hall)', '1', '208', '1-208', '1-208 (Cheonnong Hall)'],
		['전농관 208호', '1', '208', '1-208', '전농관 208호'],
		['Main Library', '21', '', 'Main Library', 'Main Library']
	];
	for (const [where, code, room, short, full] of cases) {
		assert.deepEqual(building(where), { code, room }, where);
		assert.equal(shortPlace(where), short);
		assert.equal(fullPlace(where), full);
		assert.deepEqual([building(full), shortPlace(full), fullPlace(full)], [{ code, room }, short, full]);
	}
	for (const where of ['99-101', '1-2층', '서울', '']) assert.deepEqual([building(where), fullPlace(where)], [null, where], where);
	assert.deepEqual([buildingName('37', 'ko'), buildingName('37', 'en'), buildingName('33', 'en')], ['100주년기념관', 'Centennial Hall', 'Mirae Hall']);
});

test('the map has the buildings of the catalogs, under the same names', () => {
	const drawn = new Set(campus.buildings.map(({ code }) => code).filter(Boolean));
	// The sports field and the day-care centre, which OpenStreetMap has no building for.
	assert.deepEqual(Object.keys(BUILDINGS).filter((code) => !drawn.has(code)), ['28', '36']);
	for (const [code, [ko, en] = []] of Object.entries(campus.names)) assert.deepEqual([ko, en], [BUILDINGS[code].ko, BUILDINGS[code].en]);
	const rooms = catalogs.flatMap(({ data }) => data.flatMap(({ where }) => where?.split('\n') ?? []));
	assert.ok(rooms.length > 3000);
	assert.deepEqual(rooms.filter((room) => !building(room)?.room), []);
	assert.deepEqual([...new Set(rooms.filter((room) => !drawn.has(building(room)!.code)))], ['28-B102,0', '28-B102,0 (Main Stadium)']);
});

test('departments and types have short names, each its own', () => {
	assert.deepEqual(['행정학과', '전자전기컴퓨터공학부', '교양교육부', '교양수학', '공과대학'].map(shortDept), ['행정', '전전컴', '교양', '교양수학', '공대']);
	const names = [...new Set(catalogs.filter((_, i) => i % 2 === 0).flatMap(({ deptMap }) => Object.values(deptMap)))];
	assert.deepEqual(names.filter((name) => shortDept(name).length < 2 || shortDept(name).length > 5), []);
	const short = names.map(shortDept);
	assert.deepEqual(names.filter((_, i) => short.indexOf(short[i]) !== i), []);
	assert.deepEqual([...new Set(catalogs[2].data.map(({ type }) => shortType(type!)))].sort(), ['ROTC', '교선', '교직', '교필', '전선', '전필']);
});
