import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import type { Catalog } from '../src/lib/core/types.ts';
import { SchoolRules } from '../src/lib/graduation/school/evaluate.ts';
import type { Graduation } from '../src/lib/graduation/school/format.ts';
import { toCourse } from '../src/lib/graduation/school/storage.ts';

function school(id: string) {
	const graduation: Graduation = JSON.parse(readFileSync(`src/schools/${id}/graduation.json`, 'utf8'));
	const courses = readdirSync(`static/${id}/ko`).flatMap((name) => {
		const term = /^result_(\d{4}_\d)\.json$/.exec(name)?.[1];
		if (!term) return [];
		const { data, deptMap }: Catalog = JSON.parse(readFileSync(`static/${id}/ko/${name}`, 'utf8'));
		return data.flatMap((lecture) => toCourse(lecture, deptMap, term) ?? []);
	});
	return (department: string, year: number, codes: string[] = [], path = 'single', second = '') => {
		const rules = new SchoolRules(graduation, { department, year, path, second }, (ko) => ko);
		const report = rules.evaluate({
			courses: codes.map((code) => {
				const course = courses.find((c) => c.code === code);
				assert.ok(course, `${id} ${code}`);
				return course;
			}),
			ticks: []
		});
		const row = (name: string) => {
			const found = report.rows.find((r) => r.id === name);
			assert.ok(found, name);
			return found;
		};
		return { report, row };
	};
}

test('BNUE applies the admission-year plan to teacher training and subject courses', () => {
	const count = school('bnue');
	const { report, row } = count('math', 2026, ['BN001', 'BN035', 'BN045', 'BN055', 'BN059', 'BN063', 'BN084']);
	assert.equal(report.totalTarget, 141);
	assert.equal(row('liberal').earned, 3);
	assert.equal(row('creative').earned, 4);
	assert.equal(row('teaching').target, 12);
	assert.equal(row('teaching').earned, 6);
	assert.equal(row('literacy').target, 8);
	assert.equal(row('materials').target, 25);
	assert.ok(row('materials').earned > 0);
	assert.equal(row('skills').target, 19);
	const old = count('math', 2023);
	assert.equal(old.report.totalTarget, 131);
	assert.equal(old.row('teaching').target, 14);
	assert.equal(old.row('literacy').target, 6);
	assert.equal(old.row('materials').target, 20);
	assert.equal(old.row('skills').target, 13);
});

test('BNUE tracks the two different mathematics specialization choices', () => {
	const count = school('bnue');
	const core = ['BN138', 'BN139', 'BN140', 'BN141', 'BN142', 'BN145', 'BN146'];
	const first = count('math', 2026, [...core, 'BN143', 'BN144']);
	const both = count('math', 2026, [...core, 'BN143', 'BN147']);
	assert.equal(first.row('major').target, 18);
	assert.equal(first.row('major').earned, 18);
	assert.ok(first.row('major').needs.length);
	assert.equal(both.row('major').needs.length, 0);
	assert.equal(count('pe', 2024).row('major').target, 19);
	assert.equal(count('pe', 2026).row('major').target, 18);
});


test('Kongju checks the three balanced areas and college foundations inside the general total', () => {
	const count = school('kongju');
	const { report, row } = count('computer', 2026, ['0522117', '2009094', '2009096', '2000331', '2006873', '2008417', '1001036']);
	assert.equal(report.totalTarget, 130);
	assert.equal(report.total, 20);
	assert.equal(row('major.required').target, 21);
	assert.equal(row('major.required').earned, 3);
	assert.equal(row('major.elective').target, 57);
	assert.equal(row('foundation').target, 14);
	assert.equal(row('foundation').earned, 3);
	assert.equal(row('core').earned, 5);
	assert.equal(row('balanced').earned, 9);
	for (const area of ['a', 'b', 'c']) assert.equal(row('balance-' + area).earned, 3);
	assert.equal(row('liberal').earned, 17);
});

test('Kongju separates double major and minor course requirements', () => {
	const count = school('kongju');
	const { row } = count('business', 2026, ['0522117', '0243003'], 'double', 'computer');
	assert.equal(row('major.required').earned, 3);
	assert.equal(row('major.elective').target, 18);
	assert.equal(row('second').target, 48);
	assert.equal(row('second.double-required').target, 21);
	assert.equal(row('second.double-required').earned, 3);
	const minor = count('business', 2026, ['0522117'], 'minor', 'computer');
	assert.equal(minor.row('second').target, 21);
	assert.equal(minor.row('second.minor-required').earned, 3);
	assert.equal(count('business', 2026, [], 'minor', 'law').row('second').target, 35);
});

test('Kongju applies degree and teacher-training exceptions', () => {
	const count = school('kongju');
	assert.equal(count('architecture', 2026).report.totalTarget, 160);
	assert.equal(count('emergency', 2026).report.totalTarget, 140);
	assert.equal(count('korean-edu', 2026).row('teacher').target, 22);
	assert.equal(count('edu', 2026).row('teacher').target, 10);
	assert.equal(count('korean-edu', 2026).row('literacy').target, 8);
	assert.equal(count('special-primary', 2026).row('liberal').target, 19);
});


test('Kongju preserves pre-reform teacher, general and major credits by admission year', () => {
	const count = school('kongju');
	const old = count('computer', 2024, ['2009094', '2008417']);
	assert.equal(old.row('core').target, 8);
	assert.equal(old.row('core').earned, 3);
	assert.equal(old.row('balanced').earned, 3);
	assert.equal(old.row('personal').target, 2);
	assert.equal(old.row('major.required').target, 33);
	assert.equal(old.row('major.elective').target, 54);
	const next = count('computer', 2025);
	assert.equal(next.row('core').target, 10);
	assert.equal(next.row('major.required').target, 21);
	assert.equal(next.row('major.elective').target, 66);
	assert.equal(count('korean-edu', 2022).row('literacy').target, 6);
	assert.equal(count('emergency', 2025).report.totalTarget, 130);
});
