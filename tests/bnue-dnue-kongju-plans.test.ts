import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { deflateSync } from 'node:zlib';
import XLSX from 'xlsx';
import { addElectivePlans } from '../crawler/bnue.ts';
import { addDnueDescriptions, dnueDescriptions } from '../crawler/dnue.ts';
import { addKongjuDescriptions, readKongjuDescriptions } from '../crawler/kongju-plans.ts';
import type { Catalog, Lecture } from '../src/lib/core/types.ts';

test('BNUE follows only merged overview cells and checks class time, instructor and grade', () => {
	const overview = '사례 연구와 실습을 함께 진행하는 강좌입니다.';
	const sheet = XLSX.utils.aoa_to_sheet([
		['2026학년도 1학기 1학년'],
		['과목', '분반', '요일', '교시', '담당교수', '교과목 개요'],
		['1. 미술감상', 'A', '월', '12', '가교수', overview],
		[null, 'B', '화', '12', '나교수'],
		['미술감상', 'C', '수', '12', '다교수']
	]);
	sheet['!merges'] = ['A3:A4', 'F3:F4'].map(XLSX.utils.decode_range);
	const book = XLSX.utils.book_new();
	XLSX.utils.book_append_sheet(book, sheet, '1학년 통합');
	const bytes = XLSX.write(book, { type: 'buffer' });
	const make = (date: number, prof: string, group: string): Lecture => ({
		title: '미술감상', group, credit: 2, prof: [prof], where: null, time: [{ date, sh: 9, sm: 0, eh: 10, em: 50 }]
	});
	const data = [make(0, '가교수', '1-A'), make(1, '나교수', '1-B'), make(2, '다교수', '1-C'),
		make(0, '나교수', '1-D'), make(0, '가교수', '2-A')];
	assert.throws(() => addElectivePlans(data, '2026_3', bytes), /term/);
	addElectivePlans(data, '2026_1', bytes);
	assert.deepEqual(data.map((l) => l.plan?.overview), [overview, overview, undefined, undefined, undefined]);
});

test('DNUE orders tables vertically, ignores department labels, and matches the grade cohort', () => {
	const stream = (id: number, text: string) => id + ' 0 obj\n<< /Filter /FlateDecode >>\nstream\n' +
		deflateSync(text).toString('latin1') + '\nendstream\nendobj\n';
	const hex = (text: string) => [...text].map((c) => c.charCodeAt(0).toString(16).padStart(4, '0')).join('');
	const run = (x: number, y: number, text: string) =>
		'BT /F1 12 Tf 1 0 0 -1 ' + x + ' ' + y + ' Tm [<' + hex(text) + '>]TJ ET\n';
	const overview = '우리 주변의 물리적 현상과 원리를 알아보는 수업입니다.';
	const content = run(1700, 10, '【교과목개요】') + run(271, 800, '◇ 생활속 물리탐구(Physics)') +
		run(271, 900, overview) + run(271, 500, '◇ 교육학개론') + run(271, 600, '교육학의 다양한 분야와 연구 사례를 학습한다.') +
		run(4400, 650, '교육');
	const pdf = '%PDF-1.4\n1 0 obj\n<< /Type /Page /Contents 2 0 R >>\nendobj\n' +
		'3 0 obj\n<< /Name /F1 /ToUnicode 4 0 R >>\nendobj\n' + stream(2, content) + stream(4, '<0000> <ffff> <0000>\n');
	const names = dnueDescriptions(Buffer.from(pdf, 'latin1'));
	assert.equal(names.get('교육학개론'), '교육학의 다양한 분야와 연구 사례를 학습한다.');
	const data: Lecture[] = ['1-A', '2-A'].map((group) => ({ title: '생활속의물리탐구', group, time: [], where: null, credit: 2 }));
	addDnueDescriptions(data, '2026_1', new Map([[2025, names]]));
	assert.deepEqual(data.map((l) => l.plan?.overview), [undefined, overview]);
});

test('Kongju checks department, title, registration code and credits where available', () => {
	const overview = '공학 문제를 수학적으로 분석하고 풀이 방법을 연습한다.';
	const row = (...cells: string[]) => '<tr>' + cells.map((c) => '<td>' + c + '</td>').join('') + '</tr>';
	const [entry] = readKongjuDescriptions('rce', row('교과목 번호', '명칭', '국문', '공업 수학', '', '', '', '', '학점', '3') +
		row('0477006', '영문', 'Engineering Math') + row('교과목 개요(내용): ' + overview));
	const make = (dept: number, code: string, credit: number): Lecture => ({ dept, code, credit, title: '공업수학', where: null, time: [] });
	const data = [make(1, '0477006', 3), make(2, '0477006', 3), make(1, '0477001', 3), make(1, '0477006', 2)];
	addKongjuDescriptions({ version: 1, data, deptMap: { 1: '지역건설공학과', 2: '환경공학과' } }, new Map([['지역건설공학과/공업수학', entry]]));
	assert.deepEqual(data.map((l) => l.plan?.overview), [overview, undefined, undefined, undefined]);
});

test('BNUE, DNUE and Kongju publish matching course descriptions for both languages', () => {
	for (const school of ['bnue', 'dnue', 'kongju']) {
		for (const term of ['2026_1', '2026_3']) {
			const catalog = (locale: string): Catalog => JSON.parse(readFileSync('static/' + school + '/' + locale + '/result_' + term + '.json', 'utf8'));
			const plans = catalog('ko').data.map((l) => l.plan);
			assert.deepEqual(plans, catalog('en').data.map((l) => l.plan));
			assert.ok(plans.filter((p) => p?.scope === 'course').length >= (school === 'dnue' ? 490 : school === 'bnue' ? 90 : 50));
			for (const plan of plans) if (plan?.overview) assert.doesNotMatch(plan.overview, /[◇◉▪\uffff\ufffd]|010-\d{3,4}-\d{4}/);
		}
	}
});
