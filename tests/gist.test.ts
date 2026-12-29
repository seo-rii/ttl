import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parseTimes, readRows, staffNames, toCatalogs, type Row } from '../crawler/gist.ts';
import type { Catalog } from '../src/lib/core/types.ts';
import campus from '../src/schools/gist/campus.ts';
import { building, BUILDINGS, englishPlace, fullPlace, shortPlace } from '../src/schools/gist/places.ts';
import { shortDept, shortType } from '../src/schools/gist/short.ts';

const row = (fields: Partial<Row>): Row => ({
	SNJT_DCLSS_NO: 'GS1001-01', SBJT_NO: 'GS1001', DCLSS_NO: '01', SBJT_NM: '미적분학', UNIV_CLSF_CD: 'USR01.UNIV', CPTN_DIV_NM: '필수', SUST_MJ_NM: '수리과학과',
	LT_SPRF_NM: '', PNT: '3/0/3', ROOM_NM: '', TMTBL_NM: '', TLSN_CAPA: '40', TLSN_CNT: '12', ...fields
});
// Put together here, so that no name with a number is in the source.
const numbered = (name: string) => `${name}[${'0'.repeat(5)}]`;
const catalogOf = (locale: string): Catalog => JSON.parse(readFileSync(`static/gist/${locale}/result_2026_3.json`, 'utf8'));

test('reads the table of courses out of an answer', () => {
	const answer = [
		'SSV:utf-8', 'ErrorCode:int=0', 'Dataset:dsMainTmp', '_RowType_\x1fSBJT_NO:string(32)', 'N\x1fXX0000', '',
		'Dataset:dsMain', '_RowType_\x1fSBJT_NO:string(32)\x1fROOM_NM:string(32)', 'N\x1fGS1001\x1f\x03', 'N\x1fGS1002\x1f오룡관(303호)', '', ''
	].join('\x1e');
	assert.deepEqual(readRows(answer, 'dsMain'), [{ SBJT_NO: 'GS1001', ROOM_NM: '' }, { SBJT_NO: 'GS1002', ROOM_NM: '오룡관(303호)' }]);
	assert.throws(() => readRows('<html>', 'dsMain'));
});

test('reads times, and names without the numbers of staff', () => {
	assert.deepEqual(parseTimes('화 10:30~12:00\n토 09:00~12:00'), [
		{ date: 1, sh: 10, sm: 30, eh: 12, em: 0 }, { date: 5, sh: 9, sm: 0, eh: 12, em: 0 }
	]);
	assert.deepEqual(parseTimes('All 00:00~00:00'), []);
	assert.deepEqual(staffNames([numbered('홍길동'), numbered('Hong, Gildong')].join('\n')), ['홍길동', 'Hong, Gildong']);
	assert.deepEqual(staffNames(''), []);
});

test('makes a catalog in each language with the same sections', () => {
	const numbers = { 화학과: 7 };
	const { ko, en } = toCatalogs({
		ko: [
			row({ LT_SPRF_NM: numbered('홍길동'), TMTBL_NM: '월 09:00~10:30', ROOM_NM: '지스트대학A동(107)\n자연과학동(203)' }),
			row({ SNJT_DCLSS_NO: 'AI5001-02', SBJT_NO: 'AI5001', DCLSS_NO: '02', SBJT_NM: '콜로퀴움', UNIV_CLSF_CD: 'USR01.GRSC', CPTN_DIV_NM: '선택', SUST_MJ_NM: 'AI학과', PNT: '1/0/1' })
		],
		en: [
			row({ SBJT_NM: 'Calculus', CPTN_DIV_NM: 'Mandatory Liberal Arts', SUST_MJ_NM: 'Department of Mathematical Sciences', LT_SPRF_NM: numbered('Hong, Gildong') }),
			row({ SNJT_DCLSS_NO: 'AI5001-02', SBJT_NM: '', CPTN_DIV_NM: 'Concentration Electives', SUST_MJ_NM: 'Department of AI' })
		]
	}, numbers, 5);
	assert.deepEqual(numbers, { 화학과: 7, AI학과: 8, 수리과학과: 9 });
	const time = [{ date: 0, sh: 9, sm: 0, eh: 10, em: 30 }];
	assert.deepEqual(ko, {
		data: [
			{ title: '미적분학', type: '기초필수', code: 'GS1001', group: '01', dept: 9, prof: ['홍길동'], where: '지스트대학A동(107)\n자연과학동(203)', time, credit: 3, cap: 40, reg: 12 },
			{ title: '콜로퀴움', type: '대학원 전공선택', code: 'AI5001', group: '02', dept: 8, where: null, time: [], credit: 1, cap: 40, reg: 12 }
		],
		version: 5,
		deptMap: { 8: 'AI학과', 9: '수리과학과' }
	});
	assert.deepEqual(en.data[0], {
		title: 'Calculus', type: 'Basic Required', code: 'GS1001', group: '01', dept: 9, prof: ['Hong, Gildong'],
		where: 'GIST College Bldg. A (107)\n자연과학동(203)', time, credit: 3, cap: 40, reg: 12
	});
	assert.deepEqual([en.data[1].title, en.data[1].type], ['콜로퀴움', 'Graduate Major Elective']);
	assert.deepEqual(en.deptMap, { 8: 'Department of AI', 9: 'Department of Mathematical Sciences' });
});

test('reads and shortens places in both languages', () => {
	const cases: [where: string, code: string, room: string, short: string, english: string][] = [
		['지스트대학A동(107)', 'N4', '107', '대학A동 107', 'GIST College Bldg. A (107)'],
		['지스트대학기숙사A동(200)', 'E11', '200', '기숙사A동 200', 'GIST College Dormitory A (200)'],
		['다산빌딩(학제융합연구동)(112)', 'C9', '112', '다산빌딩 112', 'Dasan Bldg. (112)'],
		['전기전자컴퓨터공학부B(B101~104(해림홀))', 'C2', 'B101~104', '전컴B동 B101~104', 'Electrical Engineering & Computer Science Bldg. B (B101~104)'],
		['신소재공학부(205-206)', 'S5', '205-206', '신소재동 205-206', 'Material Science & Engineering Bldg. (205-206)'],
		['제2학생회관(211호)', 'E9', '211', '2학생회관 211', 'Student Union Bldg. 2 (211)']
	];
	for (const [where, code, room, short, english] of cases) {
		const full = fullPlace(where);
		assert.equal(full, `(${code}) ${where}`);
		assert.equal(fullPlace(full), full);
		for (const line of [where, full, english, fullPlace(english)]) assert.deepEqual(building(line), { code, room }, line);
		assert.equal(shortPlace(full), short);
		assert.equal(englishPlace(where), english);
	}
	assert.equal(shortPlace('(N4) GIST College Bldg. A (107)'), 'College A 107');
	assert.deepEqual([shortPlace('자연과학동(203)'), building('자연과학동(203)'), englishPlace('자연과학동(203)')], ['자연과학동 203', null, '자연과학동(203)']);
	assert.deepEqual([building('N4 107'), building('n4'), shortPlace('N4 107')], [{ code: 'N4', room: '107' }, { code: 'N4', room: '' }, 'N4 107']);
	for (const where of ['', 'Cafe 3', 'Eat (2)']) assert.equal(building(where), null, where);
});

test('the catalogs have no numbers of staff, and only one building that is not on the map', () => {
	const drawn = new Set(campus.buildings.map(({ code }) => code));
	for (const code of Object.keys(BUILDINGS)) assert.ok(drawn.has(code), code);
	for (const locale of ['ko', 'en']) {
		const { data } = catalogOf(locale);
		assert.ok(!data.some((lecture) => /\[\d+\]/.test(JSON.stringify(lecture))));
		const elsewhere = data.flatMap(({ where }) => where?.split('\n') ?? []).filter((line) => !building(line));
		assert.deepEqual([...new Set(elsewhere.map((line) => line.replace(/\(.*/, '')))], ['자연과학동']);
	}
});

test('names of departments and types stay short', () => {
	assert.deepEqual(['전기전자컴퓨터공학과', '수리과학과', '화학과', '의생명공학과', '지능로봇 부전공', 'AI학과'].map(shortDept), ['전컴', '수리', '화학', '의생명', '지능로봇', 'AI']);
	assert.deepEqual(Object.values(catalogOf('ko').deptMap).filter((name) => shortDept(name).length > 4), []);
	assert.deepEqual(['전공선택', '대학원 전공선택', '연구', 'Graduate Major Elective', 'Basic Required'].map(shortType), ['전선', '대학원', '연구', 'Graduate', 'Basic Required']);
});
