import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import XLSX from 'xlsx';
import { readWorkbook } from '../crawler/cnue.ts';
import { placesOf } from '../src/lib/campus/places.ts';
import { lectureKey } from '../src/lib/core/lectures.ts';
import type { Catalog } from '../src/lib/core/types.ts';
import { SchoolRules } from '../src/lib/graduation/school/evaluate.ts';
import type { Graduation } from '../src/lib/graduation/school/format.ts';
import { toCourse } from '../src/lib/graduation/school/storage.ts';
import campus from '../src/schools/cnue/campus.ts';
import school from '../src/schools/cnue/index.ts';
import { DEPARTMENTS } from '../src/schools/cnue/short.ts';

const catalog = (term: string, locale = 'ko'): Catalog =>
	JSON.parse(readFileSync('static/cnue/' + locale + '/result_' + term + '.json', 'utf8'));

test('CNUE resolves a line-specific period inside a merged block and filters cancellations by grade', () => {
	const book = XLSX.utils.book_new(), closed = XLSX.utils.book_new();
	for (let grade = 1; grade <= 4; grade++) {
		const name = grade + '학년';
		const rows = [
			['2026학년도 1학기 강의시간표(' + name + ')'], [],
			['', '', ...Object.keys(DEPARTMENTS).slice(0, -1)],
			...Array.from({ length: 45 }, (_, i) => [i % 9 ? '' : '월화수목금'[Math.floor(i / 9)], String(i % 9 + 1)])
		];
		const sheet = XLSX.utils.aoa_to_sheet(rows);
		if (grade === 1) {
			XLSX.utils.sheet_add_aoa(sheet, [[
				'현대사회의윤리 이교수<홍310>, 통일문제연구 강사<강102> [인문과사회③] _ 23교시(2학점)\n' +
				'융합적사고와표현 강사<강207> [인문과사회④]-123교시(3학점)'
			]], { origin: 'C4' });
			sheet['!merges'] = [XLSX.utils.decode_range('C4:H6')];
		}
		XLSX.utils.book_append_sheet(book, sheet, name);
	}
	XLSX.utils.book_append_sheet(closed, XLSX.utils.aoa_to_sheet([
		['No', '교과목명', '이수구분', '학점', '심화과정', '학년'],
		[1, '통일문제연구', '교양선택', 2, '공통', '1'],
		[2, '현대사회의윤리', '교양선택', 2, '공통', '2']
	]), '폐강');
	const bytes = (workbook: XLSX.WorkBook) => XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
	const run = () => readWorkbook(bytes(book), bytes(closed), '2026_1', 1);
	const { ko, en } = run();
	assert.deepEqual(ko.data.map((l) => l.title), ['현대사회의윤리', '융합적사고와표현']);
	assert.deepEqual(ko.data.map((l) => l.time[0].sh), [10, 9]);
	assert.deepEqual(ko.data.map((l) => l.credit), [2, 3]);
	assert.deepEqual(ko.data[0].prof, ['이교수']);
	assert.equal(ko.data[1].prof, undefined);
	assert.equal(en.data[0].where, '홍310 (Hongik Hall)');
	assert.throws(() => readWorkbook(bytes(book), bytes(closed), '2026_3', 1), /Wrong CNUE term/);
	book.Sheets['3학년'].B6.v = 9;
	assert.throws(run, /Unexpected CNUE period/);
});

test('CNUE maps each identified room and preserves bare numbers without assigning a hall', () => {
	assert.deepEqual(school.building('강202'), { code: '강', room: '202' });
	assert.deepEqual(school.building('미312 (Fine Arts Hall)'), { code: '미', room: '312' });
	assert.equal(school.building('202'), null);
	for (const room of ['체육관', '무용실', '테니스장', '골프장', '운동장', '전206', '석303']) {
		assert.equal(placesOf(room, school, campus).length, 1, room);
	}
	for (const [term, count, unknown] of [['2026_1', 421, '202'], ['2026_3', 390, '204']] as const) {
		const ko = catalog(term), en = catalog(term, 'en');
		assert.equal(ko.data.length, count);
		assert.equal(en.data.length, count);
		assert.equal(new Set(ko.data.map(lectureKey)).size, count);
		assert.equal(new Set(ko.data.map((l) => l.dept)).size, 13);
		const unmapped: string[] = [];
		for (const [i, lecture] of ko.data.entries()) {
			const other = en.data[i];
			assert.equal(lectureKey(lecture), lectureKey(other));
			assert.ok(lecture.credit > 0 && lecture.credit === other.credit);
			assert.ok(lecture.dept && ko.deptMap[lecture.dept] && en.deptMap[lecture.dept]);
			assert.ok(school.types.ko.includes(lecture.type!) && school.types.en.includes(other.type!));
			assert.deepEqual(lecture.time, other.time);
			assert.ok(lecture.time.length && lecture.time.every((m) => m.sh >= 9 && m.sm === 10 && m.eh <= 18 && m.em === 0));
			assert.ok(lecture.where);
			assert.deepEqual(placesOf(lecture.where, school, campus), placesOf(other.where, school, campus));
			for (const line of lecture.where.split('\n')) if (!placesOf(line, school, campus).length) unmapped.push(line);
		}
		assert.deepEqual(unmapped, [unknown]);
	}
	const spring = catalog('2026_1').data, fall = catalog('2026_3').data;
	assert.equal(spring.filter((l) => l.title === '판화' && l.group?.startsWith('3-')).length, 2);
	assert.ok(spring.some((l) => l.title === '테니스') && !fall.some((l) => l.title === '테니스'));
	assert.ok(!spring.some((l) => l.title === '수학특수아교육'));
	assert.deepEqual(spring.find((l) => l.title === '디지털시민성과윤리')?.time, [{ date: 1, sh: 10, sm: 10, eh: 12, em: 0 }]);
});

test('CNUE applies all 48 admission-year curricula and matches real section credits to the selected program', () => {
	const graduation: Graduation = JSON.parse(readFileSync('src/schools/cnue/graduation.json', 'utf8'));
	const { data, deptMap } = catalog('2026_1');
	const courses = ['인권과평화교육', '교육사회학', '학교폭력예방및학생의이해', '미술실기1', '디지털시민성과윤리', '테니스'].map((title) => {
		const lecture = data.find((l) => l.title === title);
		assert.ok(lecture, title);
		return toCourse(lecture, deptMap, '2026_1')!;
	});
	assert.equal(Object.keys(graduation.departments).length, 12);
	for (const year of [2023, 2024, 2025, 2026]) {
		for (const department of Object.keys(graduation.departments)) {
			const rules = new SchoolRules(graduation, { year, department, path: 'single', second: '' }, (ko) => ko);
			const report = rules.evaluate({ courses, ticks: [] });
			const row = (id: string) => report.rows.find((r) => r.id === id)!;
			assert.equal(report.totalTarget, 141);
			assert.equal(report.rows.reduce((s, r) => s + (r.target ?? 0), 0), 141);
			assert.equal(row('major').target, year < 2025 ? 21 : 15);
			assert.equal(row('major').earned, department === 'ethics' ? 2 : 0);
			assert.equal(row('teaching').earned, 2);
			assert.equal(row('skills').earned, 2);
			assert.equal(row('human').earned, 2);
			assert.equal(row('creative').earned, 2);
			assert.equal(row('activities').target, year < 2025 ? 12 : 16);
			assert.ok(report.conditions.some((c) => c.label.includes('50시간')));
		}
	}
});
