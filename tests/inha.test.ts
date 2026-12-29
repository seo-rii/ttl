import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { departmentName, parseRooms, parseRows, parseSeasonalRows, parseSeasonalTerm, parseTerm, parseTimes, seasonalLists, toCatalogs, withCodesOf, type List, type Row } from '../crawler/inha.ts';
import type { Catalog } from '../src/lib/core/types.ts';
import campus from '../src/schools/inha/campus.ts';
import { BUILDINGS, building, buildingName, fullPlace, shortPlace } from '../src/schools/inha/places.ts';
import { shortDept } from '../src/schools/inha/short.ts';

const row = (id: string, title: string, type: string, time: string, prof: string, credit = '3.0'): Row => ({ id, title, type, time, prof, credit });

test('reads the table of the course list', () => {
	const cells = ['<a href=\'#\'><font color=\'blue\'>ABC1001-002</font></a>', '&nbsp;', '문화 &amp; 기술', '전체', '3.0', '교양선택', '월4,5,6(하-424)', '홍길동', '상대평가', '&nbsp;', 'Y', 'N', 'D1T4T5T6', 'N'];
	const html = `<tr><th>학수번호</th></tr><tr>\n${cells.map((cell) => `<td class="Center">${cell}</td>`).join('')}\n</tr><tr><td>비고</td></tr>`;
	assert.deepEqual(parseRows(html), [row('ABC1001-002', '문화 & 기술', '교양선택', '월4,5,6(하-424)', '홍길동')]);
});

test('reads the semester above it', () => {
	assert.equal(parseTerm('<select><option>2025 학년도 1학기</option></select><b>2026</b> 학년도 2학기 <span>E-Learning</span>'), '2026_3');
	assert.equal(parseTerm('2027 학년도 1학기'), '2027_1');
	assert.equal(parseTerm('<span>2026 Fall/Winter Semester</span>'), '2026_3');
	assert.equal(parseTerm('2027 Spring/Summer Semester'), '2027_1');
	assert.equal(parseTerm('2026 학년도 동계 계절학기'), null);
});

test('reads periods as times', () => {
	assert.deepEqual(parseTimes('월4,5,6,수4,5,6(2북364)'), [{ date: 0, sh: 10, sm: 30, eh: 12, em: 0 }, { date: 2, sh: 10, sm: 30, eh: 12, em: 0 }]);
	assert.deepEqual(parseTimes('화1,2(60주년-107) /목23,24,25(1-041)'), [{ date: 1, sh: 9, sm: 0, eh: 10, em: 0 }, { date: 3, sh: 20, sm: 0, eh: 21, em: 30 }]);
	assert.deepEqual(parseTimes('금1,2,5,6(5남125(5남)'), [{ date: 4, sh: 9, sm: 0, eh: 10, em: 0 }, { date: 4, sh: 11, sm: 0, eh: 12, em: 0 }]);
	assert.deepEqual(parseTimes('토29,30,31,32(하-424)'), [{ date: 5, sh: 23, sm: 0, eh: 24, em: 0 }]);
	assert.deepEqual(parseTimes('월1,2(4-214) /월1,2(4-215)').length, 1);
	assert.deepEqual(parseTimes('셀3(웹강의) /수7,8'), [{ date: 2, sh: 12, sm: 0, eh: 13, em: 0 }]);
	for (const none of ['', '셀0(웹강의)']) assert.deepEqual(parseTimes(none), [], none);
});

test('reads the list of a summer or winter term', () => {
	assert.deepEqual(['2026 학년도 동계 계절학기 강의시간표', '2027 학년도 하계 계절학기', 'Winter Session Course Schedule for 2026', '2026 학년도 2학기'].map(parseSeasonalTerm), ['2026_4', '2027_2', '2026_4', null]);
	const cells = (major: string, id: string, title: string, type: string, time: string) =>
		`<tr><td>${[major, `<a href="#">${id}</a>`, '&nbsp;', title, '3.0', type, time, '홍길동', '상대평가', '', 'Y', 'N'].join('</td><td align="center">')}</td></tr>`;
	const ko = parseSeasonalRows(cells('수학', 'ABC1001-902', '일반수학', '전공기초', '월~목1,2,3(5동102)') + cells('교양선택', 'XYZ1002-901', '온라인', '교양선택', '웹0(웹강의)'));
	const en = parseSeasonalRows(cells('Mathematics', 'ABC1001-902', 'Calculus', 'M-F', 'Mon~Fri1,2,3(5동102)') + cells('General Education-Elective', 'XYZ1002-901', 'Online', 'GE-E', 'WEB0(WEB)'));
	assert.deepEqual([ko[0].row.type, en[0].row.type, en[1].row.type], ['전공기초', 'Major-Foundation', 'General Education-Elective']);
	const korean = seasonalLists(ko, [{ kind: 'dept', code: '063', name: '수학과 / 수학' }]);
	assert.deepEqual(korean.map(({ kind, code, name }) => [kind, code, name]), [['dept', '063', '수학과 / 수학'], ['etc', '교양선택', '교양선택']]);
	const catalogs = toCatalogs({ ko: korean, en: withCodesOf(korean, seasonalLists(en, [{ kind: 'dept', code: '063', name: 'Mathematics / Mathematics' }])) }, { 수학과: 7 }, 5);
	assert.deepEqual([catalogs.ko.deptMap, catalogs.en.deptMap], [{ 7: '수학과', 8: '교양선택' }, { 7: 'Mathematics', 8: 'General Education-Elective' }]);
	// The English list has "Mon~Fri" for what are four days, by the Korean one and the university's calendar.
	assert.deepEqual(catalogs.en.data[0].time, [0, 1, 2, 3].map((date) => ({ date, sh: 9, sm: 0, eh: 10, em: 30 })));
	assert.deepEqual([catalogs.en.data[0].title, catalogs.en.data[1].where, catalogs.en.data[1].time], ['Calculus', 'WEB', []]);
	assert.deepEqual(parseTimes('월~목1,2,5(하-222) /월~화10,11(하-324)').map(({ date, sh, eh }) => [date, sh, eh]).sort(), [
		[0, 11, 11], [0, 13, 14], [0, 9, 10], [1, 11, 11], [1, 13, 14], [1, 9, 10], [2, 11, 11], [2, 9, 10], [3, 11, 11], [3, 9, 10]
	]);
});

test('reads the rooms, with the online part last', () => {
	const time = '셀9(웹강의) /화9,10(5남238) /목9,10(하-424)';
	assert.equal(parseRooms(time, 'ko'), '5남238\n하-424\n웹강의');
	assert.equal(parseRooms(time, 'en'), '5S238 (Building 5)\n하-424 (Inha Hi-Tech Center)\nWEB');
	assert.equal(parseRooms('화1,2(5남125(5남)', 'ko'), '5남125');
	assert.equal(parseRooms('화1,2(운동장(트) /목1,2(운동장,농)', 'ko'), '운동장');
	assert.equal(parseRooms('화1,2', 'ko'), null);
});

test('writes a department once if its major has the same name', () => {
	const names = ['기계공학과 / 기계공학', '의예과 / 의예', '건축학부 / 건축학', '경영학부 경영학과 / 경영학', '건축학부 / 건축공학', '비사대교직/군사학', 'E-Learning'];
	assert.deepEqual(names.map(departmentName), ['기계공학과', '의예과', '건축학부', '경영학과', '건축학부 / 건축공학', '비사대교직/군사학', 'E-Learning']);
});

test('makes a catalog in each language with the same departments', () => {
	const list = (kind: List['kind'], code: string, name: string, ...rows: Row[]): List => ({ kind, code, name, rows });
	const shared = row('ABC1001-001', '물체의 운동', '전공필수', '월1,2(2남338)', '홍길동,김일');
	const online = row('XYZ2002-003', '온라인 수업', '교양선택', '셀0(웹강의)', '', '1.0');
	const numbers = { 수학과: 7 };
	const { ko, en } = toCatalogs({
		ko: [list('etc', '4', 'E-Learning', online), list('etc', '5', '원어강의', shared), list('dept', '01', '기계공학과 / 기계공학', shared), list('etc', '9', '일반교양', online)],
		en: [list('dept', '01', 'Mechanical Engineering / Mechanical Engineering', { ...shared, title: 'Motion', type: 'Major-Required', time: 'MON1,MON2(', prof: 'Hong, Gildong&KIM IL' }), list('etc', '9', 'General Education')]
	}, numbers, 5);
	assert.deepEqual(numbers, { 수학과: 7, 기계공학과: 8, 일반교양: 9 });
	const time = [{ date: 0, sh: 9, sm: 0, eh: 10, em: 0 }];
	assert.deepEqual(ko, {
		data: [
			{ title: '물체의 운동', type: '전공필수', code: 'ABC1001', group: '001', dept: 8, prof: ['홍길동', '김일'], where: '2남338', time, credit: 3 },
			{ title: '온라인 수업', type: '교양선택', code: 'XYZ2002', group: '003', dept: 9, where: '웹강의', time: [], credit: 1 }
		],
		version: 5,
		deptMap: { 8: '기계공학과', 9: '일반교양' }
	});
	assert.deepEqual(en.data[0], {
		title: 'Motion', type: 'Major-Required', code: 'ABC1001', group: '001', dept: 8, prof: ['Hong, Gildong', 'KIM IL'], where: '2S338 (Building 2)', time, credit: 3
	});
	assert.deepEqual([en.data[1].title, en.data[1].where, en.deptMap], ['온라인 수업', 'WEB', { 8: 'Mechanical Engineering', 9: 'General Education' }]);
});

test('reads and shortens a place', () => {
	const cases: [where: string, code: string, room: string, short: string, full: string][] = [
		['5남238', '5', '5남238', '5남238', '5남238 (5호관)'],
		['2북579B', '2N', '2북579B', '2북579B', '2북579B (2호관)'],
		['2동259', '2S', '2동259', '2동259', '2동259 (2호관)'],
		['하-424', '하', '424', '하-424', '하-424 (하이테크센터)'],
		['하-강당', '하', '강당', '하-강당', '하-강당 (하이테크센터)'],
		['60주년-107', '60주년', '107', '60주년-107', '60주년-107 (60주년기념관)'],
		['6-326', '6', '326', '6-326', '6-326 (6호관)'],
		['1-041', '1', '041', '1-041', '1-041 (본관)'],
		['법전105', '법전', '105', '법전105', '법전105 (로스쿨관)'],
		['학군단', '학군단', '', '학군단', '학군단'],
		['5S238 (Building 5)', '5', '5S238', '5S238', '5S238 (Building 5)'],
		['하-424 (Inha Hi-Tech Center)', '하', '424', '하-424', '하-424 (Inha Hi-Tech Center)'],
		['하이테크센터 424호', '하', '424', '하-424', '하이테크센터 424호'],
		['4호관 214', '4', '214', '4-214', '4호관 214']
	];
	for (const [where, code, room, short, full] of cases) {
		assert.deepEqual(building(where), { code, room }, where);
		assert.equal(shortPlace(where), short);
		assert.equal(fullPlace(where), full);
		assert.deepEqual([building(full), shortPlace(full), fullPlace(full)], [{ code, room }, short, full]);
	}
	for (const where of ['항공-217', '운동장', '웹강의', '2남 1녀', '1-2층', '서점', '학술 모임', '']) assert.deepEqual([building(where), fullPlace(where)], [null, where], where);
	assert.deepEqual([buildingName('하', 'ko'), buildingName('하', 'en'), buildingName('4', 'ko'), buildingName('4', 'en')], ['하이테크', 'Hi-Tech', '4호관', 'Building 4']);
});

test('the map has every building of the catalogs, under the same names', () => {
	const drawn = new Set(campus.buildings.map(({ code }) => code).filter(Boolean));
	assert.deepEqual([...drawn].sort(), Object.keys(BUILDINGS).sort());
	for (const [code, [ko, en] = []] of Object.entries(campus.names)) assert.deepEqual([ko, en], [BUILDINGS[code].ko, BUILDINGS[code].en]);
	// What is not on the campus or not a building.
	const others = /^(?:항공-|송-|반바-|AI|병원|웹강의|WEB|임상실습|외부실습|실습실|교수연구실|운동장|테니스장|농구장|피클볼장)/;
	for (const locale of ['ko', 'en']) {
		const rooms = ['2026_3', '2026_4'].flatMap((term) => {
			const { data }: Catalog = JSON.parse(readFileSync(`static/inha/${locale}/result_${term}.json`, 'utf8'));
			return data.flatMap(({ where }) => where?.split('\n') ?? []);
		});
		assert.ok(rooms.length > 2700);
		assert.deepEqual(rooms.filter((room) => !building(room) && !others.test(room)), []);
	}
});

test('department names stay short', () => {
	assert.deepEqual(['기계공학과', '항공우주공학과 / 항공드론', '국어교육과', '수학과', '핵심교양'].map(shortDept), ['기계', '항공드론', '국어교육', '수학', '핵심교양']);
	const { deptMap }: Catalog = JSON.parse(readFileSync('static/inha/ko/result_2026_3.json', 'utf8'));
	assert.deepEqual(Object.values(deptMap).filter((name) => shortDept(name).length > 5), []);
});
