import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import type { Catalog } from '../src/lib/core/types.ts';
import { SchoolRules } from '../src/lib/graduation/school/evaluate.ts';
import type { Graduation } from '../src/lib/graduation/school/format.ts';
import { toCourse } from '../src/lib/graduation/school/storage.ts';

function school(id: string) {
	const graduation: Graduation = JSON.parse(readFileSync(`src/schools/${id}/graduation.json`, 'utf8'));
	const lectures = readdirSync(`static/${id}/ko`).flatMap((name) => {
		const term = /^result_(\d{4}_\d)\.json$/.exec(name)?.[1];
		if (!term) return [];
		const { data, deptMap }: Catalog = JSON.parse(readFileSync(`static/${id}/ko/${name}`, 'utf8'));
		return data.flatMap((lecture) => toCourse(lecture, deptMap, term) ?? []);
	});
	return (department: string, year: number, codes: string[] = [], path = 'single', second = '') => {
		const rules = new SchoolRules(graduation, { department, year, path, second }, (ko) => ko);
		const courses = codes.map((code) => {
			const course = lectures.find((c) => c.code === code);
			assert.ok(course, `${id} ${code}`);
			return course;
		});
		const report = rules.evaluate({ courses, ticks: [] });
		const row = (name: string) => {
			const found = report.rows.find((r) => r.id === name);
			assert.ok(found, name);
			return found;
		};
		return { report, row };
	};
}

test('POSTECH counts STC inside the major once, including a math course required by computer science', () => {
	const count = school('postech');
	const { report, row } = count('csed', 2026, ['CSED211', 'CSED233', 'MATH230', 'CSED101', 'MSUS103']);
	assert.equal(report.totalTarget, 131);
	assert.equal(report.total, 12.5);
	assert.equal(row('major.required').target, 34);
	assert.equal(row('major.required').earned, 9);
	assert.equal(row('stc').earned, 9);
	assert.equal(row('base').earned, 3);
	assert.equal(row('gedu').earned, 0.5);
	assert.equal(count('csed', 2024).report.totalTarget, 128);
	assert.equal(count('semi', 2026).row('base').target, 25);
	assert.equal(count('csed', 2026, [], 'double', 'phys').row('second').target, 38);
});

test('Ewha counts the computer science foundation separately and keeps its elective requirement', () => {
	const count = school('ewha');
	const { report, row } = count('computer', 2026, ['20481', '20477', '36503', '38403', '10023', '11352']);
	assert.equal(report.totalTarget, 139);
	assert.equal(row('major.required').target, 21);
	assert.equal(row('major.required').earned, 9);
	assert.ok(row('major.required').needs.some((need) => need.label.includes('전공필수(선택)')));
	assert.equal(row('major.elective').target, 42);
	assert.equal(row('foundation').target, 27);
	assert.equal(row('foundation').earned, 3);
	assert.equal(row('ewha').earned, 3);
	assert.equal(row('writing').earned, 3);
	assert.equal(count('computer', 2023).row('foundation').target, 29);
});

test('Ewha uses the lower major minimum with a double major, keeping the foundation of each', () => {
	const count = school('ewha');
	const { row } = count('business', 2026, ['22233', '33861', '20481'], 'double', 'computer');
	assert.equal(row('major.required').target, 19);
	assert.equal(row('major.elective').target, 30);
	assert.equal(row('foundation').earned, 3);
	assert.equal(row('second').target, 51);
	assert.equal(row('second').earned, 3);
	assert.equal(row('second.double-basics').target, 27);
	assert.equal(count('business', 2026, [], 'minor', 'computer').row('major.elective').target, 44);
});
