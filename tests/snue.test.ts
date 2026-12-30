import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import XLSX from 'xlsx';
import { readWorkbook } from '../crawler/snue.ts';
import { placesOf } from '../src/lib/campus/places.ts';
import { lectureKey } from '../src/lib/core/lectures.ts';
import type { Catalog } from '../src/lib/core/types.ts';
import { SchoolRules } from '../src/lib/graduation/school/evaluate.ts';
import type { Graduation } from '../src/lib/graduation/school/format.ts';
import { toCourse } from '../src/lib/graduation/school/storage.ts';
import campus from '../src/schools/snue/campus.ts';
import school from '../src/schools/snue/index.ts';

const catalog = (term: string, locale = 'ko'): Catalog =>
	JSON.parse(readFileSync('static/snue/' + locale + '/result_' + term + '.json', 'utf8'));

test('SNUE deduplicates shared electives and preserves reused sections and the lunch break', () => {
	const book = XLSX.utils.book_new();
	for (const grade of '1234') for (const stream of 'AB') {
		const sheet = XLSX.utils.aoa_to_sheet([
			['2026학년도 2학기 학과별 시간표'],
			['학과', '수34\n정보\n과학의이해\nA\n교양\n김교수\n정보1실(204호)',
				'수56\n정치학(A)\n교양\n정교수\nE-408', '금78\n정치학\nA\n교양\n신규강사\n연강403, 410']
		]);
		sheet['!merges'] = [XLSX.utils.decode_range('D2:E2')];
		XLSX.utils.sheet_add_aoa(sheet, [['금12\n법학(A)\n교양\n정교수\nE-401']], { origin: 'E2' });
		XLSX.utils.book_append_sheet(book, sheet, grade + stream);
	}
	const buffer = XLSX.write(book, { type: 'buffer', bookType: 'xlsx' });
	const { ko, en } = readWorkbook(buffer, '2026_3', 1);
	assert.equal(ko.data.length, 3);
	assert.deepEqual(ko.data.map((l) => l.group), ['A', 'A', 'A-2']);
	assert.equal(ko.data[0].credit, 1);
	assert.equal(en.data[0].code, 'a22120');
	assert.deepEqual(ko.data[0].time[0], { date: 2, sh: 11, sm: 0, eh: 12, em: 50 });
	assert.deepEqual(ko.data[1].time[0], { date: 2, sh: 13, sm: 30, eh: 15, em: 20 });
	assert.deepEqual(ko.data[2].time[0], { date: 4, sh: 15, sm: 30, eh: 17, em: 20 });
	assert.equal(ko.data[2].prof, undefined);
	assert.match(ko.data[2].where!, /연강410/);
	assert.throws(() => readWorkbook(buffer, '2026_1', 1), /semester/);
});

test('SNUE maps rooms in either locale and leaves the building of a bare number unresolved', () => {
	assert.deepEqual(school.building('정보3실(302)'), { code: '16', room: '302' });
	assert.deepEqual(school.building('평생2관-106'), { code: '6', room: '106' });
	assert.equal(school.building('408'), null);
	const section = catalog('2026_3').data.find((l) => l.code === 'a13114' && l.group === 'G')!;
	assert.equal(section.prof, undefined);
	assert.deepEqual(section.where!.split('\n').map(school.shortPlace), ['E311', '인306']);
	for (const term of school.semesters.selectable) {
		const ko = catalog(term), en = catalog(term, 'en');
		assert.ok(ko.data.length > 450);
		assert.equal(new Set(ko.data.map(lectureKey)).size, ko.data.length);
		assert.equal(ko.data.length, en.data.length);
		for (const [i, l] of ko.data.entries()) {
			const other = en.data[i];
			assert.ok(!l.prof?.some((p) => /^신규(?:강사)?[A-Z]?$/.test(p)));
			assert.equal(lectureKey(l), lectureKey(other));
			assert.ok(l.dept && ko.deptMap[l.dept] && en.deptMap[l.dept]);
			assert.ok(l.credit > 0 && l.credit === other.credit);
			assert.ok(school.types.ko.includes(l.type!) && school.types.en.includes(other.type!));
			assert.deepEqual(l.time, other.time);
			assert.ok(l.time.length && l.time.every((t) => school.periods.regular.includes(t.sh * 60 + t.sm)));
			assert.deepEqual(placesOf(l.where, school, campus), placesOf(other.where, school, campus));
			for (const line of l.where?.split('\n') ?? []) {
				assert.equal(placesOf(line, school, campus).length, line === '408' ? 0 : 1, line);
			}
		}
	}
});

test('SNUE checks teacher training, 13 concentrations and the 2023 credit distribution', () => {
	const rules: Graduation = JSON.parse(readFileSync('src/schools/snue/graduation.json', 'utf8'));
	const { data, deptMap } = catalog('2026_1');
	const credits = (year: number) => {
		const plan = new SchoolRules(rules, { year, department: 'information', path: 'single', second: '' }, (ko) => ko);
		const courses = ['현대사조', '교직실무', '교육용프로그래밍언어'].map((title) =>
			toCourse(data.find((l) => l.title === title)!, deptMap, '2026_1')!);
		return plan.evaluate({ courses, ticks: [] });
	};
	assert.equal(Object.keys(rules.departments).length, 13);
	const report = credits(2026);
	assert.equal(report.totalTarget, 140);
	assert.equal(report.total, 6);
	assert.equal(report.rows.find((r) => r.id === 'major')!.earned, 2);
	assert.equal(report.rows.find((r) => r.id === 'electives')!.earned, 2);
	assert.equal(report.rows.find((r) => r.id === 'teaching')!.target, 7);
	const old = credits(2023);
	assert.equal(old.rows.find((r) => r.id === 'teaching')!.target, 6);
	assert.equal(old.rows.find((r) => r.id === 'core')!.target, 24);
	assert.equal(old.rows.find((r) => r.id === 'electives')!.target, 10);
});
