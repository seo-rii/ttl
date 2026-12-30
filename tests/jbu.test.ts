import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import XLSX from 'xlsx';
import { meetings, readWorkbook } from '../crawler/jbu.ts';
import { placesOf } from '../src/lib/campus/places.ts';
import { lectureKey } from '../src/lib/core/lectures.ts';
import type { Catalog } from '../src/lib/core/types.ts';
import { SchoolRules } from '../src/lib/graduation/school/evaluate.ts';
import type { Graduation } from '../src/lib/graduation/school/format.ts';
import { toCourse } from '../src/lib/graduation/school/storage.ts';
import campus from '../src/schools/jbu/campus.ts';
import school from '../src/schools/jbu/index.ts';

const catalog = (term: string, locale = 'ko'): Catalog =>
	JSON.parse(readFileSync('static/jbu/' + locale + '/result_' + term + '.json', 'utf8'));

test('JBU reads both header layouts, section numbers, split rooms and gaps between periods', () => {
	const section = {
		학년도: 2026, 과목코드: '11743', 분반: '02', 과목명: '말하기와사고', 강의실: 'C5-0604-1/C5-0709',
		개설전공: '학생성장교양학부', 이수구분: '기교', 교원명: '김홍신', 학점: 2, 수용인원: 50
	};
	const time = '월(1,2,7,8)화(3,4)';
	function book(fall: boolean) {
		const x = XLSX.utils.book_new();
		const row = fall ? { 학기: '2학기', '요일(교시)': time, ...section } : { ...section, 강의시간: time };
		const sheet = XLSX.utils.aoa_to_sheet([['개설강좌'], Object.keys(row), Object.values(row)]);
		XLSX.utils.book_append_sheet(x, sheet, '개설강좌');
		return XLSX.write(x, { bookType: 'xlsx', type: 'buffer' });
	}
	const data = readWorkbook(book(false), '2026_1', 1);
	const [l] = data.ko.data;
	assert.deepEqual(data, readWorkbook(book(true), '2026_3', 1));
	assert.equal(l.group, '02');
	assert.equal(l.cap, 50);
	assert.deepEqual(l.time, [
		{ date: 0, sh: 9, sm: 10, eh: 11, em: 0, room: 'C5-0604-1' },
		{ date: 0, sh: 15, sm: 10, eh: 17, em: 0, room: 'C5-0604-1' },
		{ date: 1, sh: 11, sm: 10, eh: 13, em: 0, room: 'C5-0709' }
	]);
	assert.throws(() => readWorkbook(book(true), '2026_1', 1), /semester/);
	assert.throws(() => meetings('월(1,2)화(15)', []), /period/);
	assert.throws(() => meetings('금(3)주말', []), /time/);
});

test('JBU maps classrooms on both campuses and retains scheduled online classes in both locales', () => {
	assert.deepEqual(school.building('C5-0604-1 (건원관)'), { code: 'C5', room: '0604-1' });
	assert.deepEqual(school.building('C7-0101'), { code: 'C7', room: '0101' });
	assert.equal(school.building('온라인'), null);
	for (const term of school.semesters.selectable) {
		const ko = catalog(term), en = catalog(term, 'en');
		assert.ok(ko.data.length > 1800);
		assert.equal(new Set(ko.data.map(lectureKey)).size, ko.data.length);
		assert.equal(ko.data.length, en.data.length);
		assert.ok(ko.data.some((l) => l.where === '온라인'));
		for (const [i, l] of ko.data.entries()) {
			const other = en.data[i];
			assert.equal(lectureKey(l), lectureKey(other));
			assert.deepEqual(l.time, other.time);
			assert.ok(l.time.length && l.time.every((t) => school.periods.regular.includes(t.sh * 60 + t.sm)));
			assert.ok(school.types.ko.includes(l.type!) && school.types.en.includes(other.type!));
			assert.deepEqual(placesOf(l.where, school, campus), placesOf(other.where, school, campus));
			for (const line of l.where?.split('\n') ?? []) {
				assert.equal(placesOf(line, school, campus).length, line === '온라인' ? 0 : 1, line);
			}
		}
	}
});

test('JBU distinguishes the old advanced major, required credits and nursing exceptions by admission year', () => {
	const rules: Graduation = JSON.parse(readFileSync('src/schools/jbu/graduation.json', 'utf8'));
	const { data, deptMap } = catalog('2026_1');
	const check = (year: number, department = 'business') => {
		const plan = new SchoolRules(rules, { year, department, path: 'single', second: '' }, (ko) => ko);
		const courses = ['11743', '11718', '10980', '61790'].map((code) => toCourse(data.find((l) =>
			l.code === code && (l.type?.endsWith('교') || deptMap[l.dept!] === '경영학전공'))!, deptMap, '2026_1')!);
		const report = plan.evaluate({ courses, ticks: [] });
		return { report, row: (key: string) => report.rows.find((r) => r.id === key)! };
	};
	const current = check(2026);
	assert.equal(current.report.totalTarget, 125);
	assert.equal(current.row('major.required').target, 15);
	assert.equal(current.row('major.required').earned, 3);
	assert.equal(current.row('major.elective').earned, 1);
	assert.equal(current.row('foundation').target, 14);
	assert.equal(current.row('foundation').earned, 2);
	assert.equal(current.row('core').earned, 1);
	assert.equal(current.row('distribution').target, 12);
	const old = check(2023);
	assert.equal(old.report.totalTarget, 130);
	assert.equal(old.row('major').target, 70);
	assert.equal(old.row('foundation').target, 10);
	assert.equal(check(2024, 'nursing').row('distribution').target, 9);
	assert.equal(check(2025, 'nursing').report.totalTarget, 133);
	const nurse = check(2026, 'nursing');
	assert.equal(nurse.report.totalTarget, 130);
	assert.equal(nurse.row('distribution').target, 4);
	assert.equal(nurse.row('major.required').earned, 0);
});
