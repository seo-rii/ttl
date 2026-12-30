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

test('Sejong separates major foundations from major credits starting in 2024', () => {
	const count = school('sejong');
	const { report, row } = count('computer', 2026, ['009952', '004118', '009912', '000304', '011300', '011614']);
	assert.equal(report.totalTarget, 130);
	assert.equal(row('major.required').target, 21);
	assert.equal(row('major.required').earned, 6);
	assert.equal(row('major.elective').target, 39);
	assert.equal(row('foundation').earned, 6);
	assert.equal(row('foundation').target, 15);
	assert.equal(row('academic').earned, 3);
	assert.equal(row('core').earned, 1);
	assert.equal(row('core').target, 12);
	const old = count('computer', 2023, ['009912']);
	assert.equal(old.row('major.required').target, 33);
	assert.equal(old.row('major.required').earned, 3);
	assert.equal(old.row('core').target, 13);
	const revised = count('computer', 2023, ['011614', '011839', '012150', '012151', '012152', '011238', '011304', '009068']);
	assert.equal(revised.row('core').earned, 13);
	assert.equal(revised.row('core').needs.length, 0);
});

test('Sejong excludes the home field from balanced studies and checks three areas', () => {
	const count = school('sejong');
	const { row } = count('computer', 2026, ['011305', '011306', '011309', '011312', '011318']);
	assert.equal(row('balance').target, 9);
	assert.equal(row('balance').earned, 9);
	assert.equal(row('balance').needs.length, 0);
	assert.equal(count('computer', 2026, ['011309']).row('balance').earned, 0);
	assert.equal(count('computer', 2022).row('balance').target, 6);
	assert.ok(!count('sport', 2023).report.rows.some((entry) => entry.id === 'core'));
	assert.equal(count('sport', 2024).row('core').target, 13);
});

test('Sejong applies the architecture and law exceptions and the designated CS double major courses', () => {
	const count = school('sejong');
	assert.equal(count('arch', 2026).report.totalTarget, 163);
	assert.equal(count('arch', 2026).row('foundation').target, 10);
	assert.equal(count('cyber', 2026).report.totalTarget, 140);
	assert.equal(count('business', 2026, [], 'minor', 'arch').row('second').target, 51);
	const { row } = count('law', 2026, ['009952', '004310'], 'double', 'computer');
	assert.equal(row('major.required').target, 21);
	assert.equal(row('major.elective').target, 18);
	assert.equal(row('second').target, 39);
	assert.equal(row('second.designated').target, 12);
	assert.equal(row('second.designated').earned, 6);
});

test('UNIST counts AI applications and common major core inside the degree only once', () => {
	const count = school('unist');
	const { report, row } = count('cse', 2026, ['CSE241', 'CSE465', 'CSE311', 'CSE331', 'ITP107', 'ITP117']);
	assert.equal(report.totalTarget, 124);
	assert.equal(report.total, 18);
	assert.equal(row('major.required').earned, 9);
	assert.equal(row('major.elective').earned, 3);
	assert.equal(row('major-core').target, 12);
	assert.equal(row('major-core').earned, 3);
	assert.equal(row('ai-app').earned, 3);
	assert.equal(row('ai').earned, 6);
});

test('UNIST selects the correct science and business fundamentals for each cohort', () => {
	const count = school('unist');
	const { row } = count('cse', 2026, ['MTH111', 'PHY101', 'CHM101', 'PHY107', 'CHM105', 'BIO101', 'MTH203', 'ITP112', 'UNI111']);
	assert.equal(row('basic').earned, 14);
	assert.equal(row('basic-choice').earned, 7);
	assert.equal(row('basic-choice').target, 13);
	assert.equal(row('sla').target, 12);
	const previous = count('cse', 2025, ['ITP107', 'ITP117']);
	assert.equal(previous.row('basic').earned, 3);
	assert.equal(previous.row('basic').target, 17);
	assert.equal(previous.row('basic-choice').earned, 3);
	assert.equal(previous.row('basic-choice').target, 16);
	assert.equal(previous.row('sla').target, 18);
	assert.equal(count('mgt', 2026).row('basic').target, 6);
	assert.equal(count('sse', 2026).row('major.required').target, 27);
});

test('UNIST checks double major and minor prerequisites separately', () => {
	const count = school('unist');
	const { row } = count('men', 2026, ['CSE241', 'CSE331', 'MTH203', 'ITP112'], 'double', 'cse');
	assert.equal(row('second').target, 39);
	assert.equal(row('second.double-required').earned, 6);
	assert.equal(row('second.double-basics').target, 13);
	assert.equal(row('second.double-basics').earned, 6);
	assert.equal(count('men', 2026, [], 'minor', 'cse').row('second').target, 30);
});
