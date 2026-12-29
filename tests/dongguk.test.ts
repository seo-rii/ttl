import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { departmentName, parseRooms, parseRows, parseTimes, toCatalogs, type Row } from '../crawler/dongguk.ts';
import type { Catalog } from '../src/lib/core/types.ts';
import campus from '../src/schools/dongguk/campus.ts';
import { BUILDINGS, building, buildingName, fullPlace, shortPlace } from '../src/schools/dongguk/places.ts';
import { shortDept, shortType } from '../src/schools/dongguk/short.ts';

const TERMS = ['2026_2', '2026_3', '2026_4'];
const catalog = (term: string, locale: string): Catalog => JSON.parse(readFileSync(`static/dongguk/${locale}/result_${term}.json`, 'utf8'));

const row = (more: Partial<Row>): Row => ({
	SBJ_NO: 'ABC1001', DVCLS: '01', SBJ_NM: '물체의 운동', SBJ_ENG_NM: 'Motion', CDT: '3.0', CPDIV_CD: '전공', CPDIV_CD_NM: '전공', DETL_CURI_CD_NM: '기초',
	COLG_NM: '이과대학', DPT_NM: '물리학과', MJR_NM: null, OPEN_DPTMJR_CD: 'DS030207', DEPT_ENG_ABR_NM: 'Physics', PROF_KOR_DSC: '홍길동, 김일, 홍길동',
	TMTBL_KOR_DSC: '월, 수 4교시(12:00) ~ 5교시(13:30)', ROOM_KOR_DSC: 'A233(명진관 307-233 강의실)', TKCRS_PCNT: 31, ALL_FULL_PCNT: 40, ...more
});

test('reads the answers of the course list', () => {
	const rows = parseRows(JSON.stringify({ dsMain: [{ ...row({}), EMP_NO: '1', REMK_DSC: '비고' }] }));
	assert.deepEqual(rows, [row({})]);
	assert.equal(parseRows('{"ERRMSGINFO":{"ERRMSG":"2027-1학기 시간표조회기간 아닙니다."}}'), null);
	assert.throws(() => parseRows('{"ERRMSGINFO":{"ERRMSG":"요청 작업 처리중 오류가 발생하였습니다."}}'), /오류/);
	assert.throws(() => parseRows('{"dsMain":[]}'));
});

test('reads the hours, and joins those that follow each other', () => {
	const read = (text: string) => parseTimes(text).map(({ date, sh, sm, eh, em }) => [date, sh * 100 + sm, eh * 100 + em]);
	assert.deepEqual(read('월, 수 4교시(12:00) ~ 5교시(13:30), 금 2.5교시(10:30) ~ 4교시(12:30)'), [[0, 1200, 1330], [2, 1200, 1330], [4, 1030, 1230]]);
	assert.deepEqual(read('월 10교시(18:00) ~ 12.5교시(20:30), 월 8교시(16:00) ~ 9.5교시(18:00)'), [[0, 1600, 2030]]);
	assert.deepEqual(read('화 11교시(18:50) ~ 13.5교시(21:30)'), [[1, 1850, 2130]]);
	assert.deepEqual(read(''), []);
});

test('writes the rooms with the building of its own name', () => {
	const cases: [listed: string, ko: string, en: string][] = [
		['K344(학술/문화관 102-344 344 강의실)', '문화관 K344', 'Munhwa Hall K344'],
		['M306(사회과학/경영관 201-322 강의실_스마트)', '사회과학관 M306 (201-322)', 'Social Science Building M306 (201-322)'],
		['209(사회과학/경영관 202-296 MBA 201 강의실)', '경영관 209 MBA 201 강의실 (202-296)', 'Business Building 209 (202-296)'],
		['(학술/문화관 101-B187 B187 영산회상실)', '학술관 B187 영산회상실', 'Haksul Hall B187'],
		['E347(원흥관 1,3 405-347 강의실_스마트), (과학관 308-407 일반화학실험실A)', '원흥관 E347\n과학관 407 일반화학실험실A', 'Wonheung Hall E347\nScience Building 407'],
		['B262(법학/만해관 303-208 무진선원(좌선실)), 202(계산관A 508-202 좌선실)', '법학관·만해관 B262 무진선원(좌선실) (303-208)\n계산관A 202 좌선실', 'Law Building · Manhae Hall B262 (303-208)\nGyesan Hall A 202'],
		['P301(정보문화관P 407-105 정보 PBL)', '정보문화관 P301 정보 PBL (407-105)', 'Information & Cultural Hall P301 (407-105)'],
		['4142(신공학관(기숙사) 401-4142 신공학관 강당_스마트)', '신공학관 4142 강당', 'Engineering Building II 4142'],
		['205(상영바이오관 1104-205 강의실)', '상영바이오관 205 (바이오메디캠퍼스)', '상영바이오관 205 (Bio-Medi Campus)'],
		['(기타건물 A41098001 대운동장)', '대운동장', '대운동장']
	];
	for (const [listed, ko, en] of cases) assert.deepEqual([parseRooms(listed, 'ko'), parseRooms(listed, 'en')], [ko, en]);
	assert.equal(parseRooms('A233(명진관 307-233 강의실), A233(명진관 307-233 강의실)', 'ko'), '명진관 A233');
	assert.equal(parseRooms('', 'ko'), null);
});

test('names the departments', () => {
	const names = [['이과대학', '수학과', null], ['공과대학', '공과대', null], ['공과대학', null, null], ['경영대학', '경영대학(광역화)', null], ['경영대학', '경영학부', null], ['사회과학대학', '사회.언론정보학부', '사회학전공'], ['다르마칼리지', null, null], ['행정및부속기관', '학군단', null]];
	assert.deepEqual(names.map(([COLG_NM, DPT_NM, MJR_NM]) => departmentName({ COLG_NM, DPT_NM, MJR_NM })), [
		'수학과', '공과대학', '공과대학', '경영대학', '경영학부', '사회·언론정보학부 / 사회학전공', '다르마칼리지', '학군단'
	]);
});

test('makes a catalog in each language with the same departments', () => {
	const numbers = { 수학과: 7 };
	const { ko, en } = toCatalogs([
		row({ SBJ_NO: 'RGC1001', CPDIV_CD: '공교', CPDIV_CD_NM: '공통교양', DETL_CURI_CD_NM: '동국인성', COLG_NM: '다르마칼리지', DPT_NM: null, OPEN_DPTMJR_CD: 'DS0340', DEPT_ENG_ABR_NM: 'Dharma', PROF_KOR_DSC: null, TMTBL_KOR_DSC: null, ROOM_KOR_DSC: null, ALL_FULL_PCNT: null }),
		row({}),
		row({ SBJ_NO: 'ABC1002', DPT_NM: '건축공학부', OPEN_DPTMJR_CD: 'DS030706', DEPT_ENG_ABR_NM: 'Architectural Engineering' }),
		row({ SBJ_NO: 'ABC1003', DPT_NM: '건축공학부', MJR_NM: '건축공학전공', OPEN_DPTMJR_CD: 'DS03070601', DEPT_ENG_ABR_NM: 'Architectural Engineering' })
	], numbers, 5);
	assert.deepEqual(numbers, { 수학과: 7, 건축공학부: 8, '건축공학부 / 건축공학전공': 9, 다르마칼리지: 10, 물리학과: 11 });
	const time = [0, 2].map((date) => ({ date, sh: 12, sm: 0, eh: 13, em: 30 }));
	assert.deepEqual(ko.data[0], { title: '물체의 운동', type: '전공(기초)', code: 'ABC1001', group: '01', dept: 11, prof: ['홍길동', '김일'], where: '명진관 A233', time, credit: 3, cap: 40, reg: 31 });
	assert.deepEqual(ko.data[3], { title: '물체의 운동', type: '공통교양(동국인성)', code: 'RGC1001', group: '01', dept: 10, where: null, time: [], credit: 3 });
	assert.deepEqual([en.data[0].title, en.data[0].type, en.data[0].where, en.data[3].type], ['Motion', 'Major (Basic)', 'Myeongjin Hall A233', 'Common Liberal Arts (Dongguk Personality)']);
	assert.deepEqual(en.deptMap, { 8: 'Architectural Engineering', 9: 'Architectural Engineering (Major)', 10: 'Dharma College', 11: 'Physics' });
});

test('reads and shortens a place', () => {
	const cases: [where: string, code: string, room: string, short: string, full?: string][] = [
		['문화관 K344', '102', 'K344', 'K344'],
		['K344', '102', 'K344', 'K344', '문화관 K344'],
		['사회과학관 M306 (201-322)', '201', 'M306', 'M306'],
		['경영관 209 MBA 201 강의실 (202-296)', '201', '209', '경영관 209'],
		['Business Building 209 (202-296)', '201', '209', 'Business 209'],
		['법학관 B256', '303', 'B256', 'B256'],
		['법학관·만해관 B262 무진선원(좌선실) (303-208)', '303', 'B262', 'B262'],
		['Law Building · Manhae Hall B262 (303-208)', '303', 'B262', 'B262'],
		['학술관 B187 영산회상실', '101', 'B187', '학술관 B187'],
		['체육관 113 경기장 (502-143)', '502', '113', '체육관 113'],
		['정보문화관 P301 정보 PBL (407-105)', '407', 'P301', 'P301'],
		['Information & Cultural Hall Q302 (408-329)', '408', 'Q302', 'Q302'],
		['신공학관 3107호', '401', '3107', '신공학관 3107'],
		['Engineering Building II 3107', '401', '3107', 'Engineering II 3107'],
		['계산관A 202 좌선실', '508', '202', '계산관A 202'],
		['학생회관', '학생회관', '', '학생회관']
	];
	for (const [where, code, room, short, full = where] of cases) {
		assert.deepEqual(building(where), { code, room }, where);
		assert.equal(shortPlace(where), short);
		assert.equal(fullPlace(where), full);
	}
	for (const [where, short] of [['상영바이오관 205 농학과후배사랑 강의실 (바이오메디캠퍼스)', '상영바이오관 205'], ['충무로영상센터 신관 B1V41 계단실', '충무로영상센터 신관 B1V41'], ['수영장 209 조소2 실기실', '수영장 209'], ['대운동장', '대운동장'], ['', '']]) {
		assert.deepEqual([building(where), shortPlace(where), fullPlace(where)], [null, short, where]);
	}
	assert.deepEqual([buildingName('201', 'ko'), buildingName('201', 'en'), buildingName('307', 'ko'), buildingName('307', 'en')], ['사회과학·경영관', 'Social Science · Business', '명진관', 'Myeongjin Hall']);
});

test('the map has every building of the catalogs, under the same names', () => {
	const drawn = new Set(campus.buildings.map(({ code }) => code).filter(Boolean));
	assert.deepEqual([...drawn].sort(), Object.keys(BUILDINGS).sort());
	for (const [code, [ko, en] = []] of Object.entries(campus.names)) assert.deepEqual([ko, en], [BUILDINGS[code].ko, BUILDINGS[code].en]);
	// What is elsewhere, on a field, or not on the university's campus map.
	const others = / \((?:바이오메디캠퍼스|Bio-Medi Campus)\)$|^(?:충무로영상센터|Chungmuro|수영장|Swimming Pool|대운동장)/;
	for (const locale of ['ko', 'en']) {
		const rooms = TERMS.flatMap((term) => catalog(term, locale).data.flatMap(({ where }) => where?.split('\n') ?? []));
		assert.ok(rooms.length > 2400);
		assert.deepEqual(rooms.filter((room) => !building(room) && !others.test(room)), []);
		assert.deepEqual(rooms.filter((room) => shortPlace(room).length > (locale === 'ko' ? 16 : 53)), []);
	}
});

test('departments and types have short names of their own', () => {
	for (const term of TERMS) {
		const { data, deptMap } = catalog(term, 'ko');
		const short = Object.values(deptMap).map(shortDept);
		assert.deepEqual(short.filter((name) => name.length < 2 || name.length > 5), []);
		assert.deepEqual(short.filter((name, i) => short.indexOf(name) !== i), []);
		assert.deepEqual([...new Set(data.map(({ type }) => shortType(type!)))].filter((type) => type.length !== 2), []);
	}
	assert.deepEqual(['공통교양(동국인성)', '전공필수(기초)', 'Major (Basic)', 'Common Liberal Arts (SW)'].map(shortType), ['공교', '전필', 'Major', 'Common LA']);
});

test('the catalogs have no staff numbers, addresses or phone numbers', () => {
	for (const term of TERMS) for (const locale of ['ko', 'en']) assert.doesNotMatch(readFileSync(`static/dongguk/${locale}/result_${term}.json`, 'utf8'), /EMP_NO|@[\w-]+\.|\d{2,3}-\d{3,4}-\d{4}/);
});
