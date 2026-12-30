import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type { Catalog } from '../src/lib/core/types.ts';
import type { Course } from '../src/lib/graduation/model.ts';
import { cohortOf, outstanding, SchoolRules } from '../src/lib/graduation/school/evaluate.ts';
import type { Graduation } from '../src/lib/graduation/school/format.ts';
import { toCourse } from '../src/lib/graduation/school/storage.ts';

const graduation: Graduation = JSON.parse(readFileSync('src/schools/dnue/graduation.json', 'utf8'));
const curriculum: Record<string, [string, number, string]> = JSON.parse(readFileSync('src/schools/dnue/courses.json', 'utf8'));
const catalog = new Map<string, Course>();
for (const term of ['2026_1', '2026_3']) {
	const { data, deptMap }: Catalog = JSON.parse(readFileSync('static/dnue/ko/result_' + term + '.json', 'utf8'));
	for (const lecture of data) {
		const course = toCourse(lecture, deptMap, term)!;
		catalog.set(course.code, course);
	}
}

// The timetable has the 2023 cohort's two-credit 교직실무. Later cohorts take 디지털교육 separately.
// Use the curriculum for courses absent from these two terms and add off-campus practica by title.
function taken(title: string, year: number): Course {
	const [code, credit, type] = curriculum[title] ?? ['', title === '수업실습Ⅱ및실무실습' ? 2 : 1, '교육실습'];
	const course = catalog.get(code) ?? { code, title, credit, type, au: 0, semester: year + '_1' };
	return title === '교직실무' && year >= 2024 ? { ...course, credit: 1 } : course;
}

const rules = (department: string, year: number) =>
	new SchoolRules(graduation, { department, year, path: 'single', second: '' }, (ko) => ko);

test('DNUE can meet all credit and course requirements in all 65 admission-year and concentration combinations', () => {
	assert.equal(Object.keys(graduation.departments).length, 13);
	for (const [department, program] of Object.entries(graduation.departments)) {
		for (let year = 2022; year <= 2026; year++) {
			const context = year + ' ' + department;
			const rows = [...cohortOf(graduation.common, year)!.rows, ...cohortOf(program.cohorts, year)!.rows!];
			const courses = rows.flatMap((row) => [
				...(row.all ?? []).map(({ title }) => taken(title, year)),
				...(row.groups ?? []).map(({ of }) => taken(of.titles![0], year))
			]);
			const report = rules(department, year).evaluate({ courses, ticks: [] });
			assert.equal(report.totalTarget, 140, context);
			assert.equal(report.total, 140, context);
			assert.deepEqual(report.rows.filter(outstanding).map((row) => row.id), [], context);
			assert.equal(report.rows.find((row) => row.id === 'major')!.earned, 82, context);
			const teaching = report.rows.find((row) => row.id === 'teaching')!.used;
			assert.equal(teaching.find((c) => c.title === '교직실무')?.credit, year < 2024 ? 2 : 1, context);
			assert.equal(teaching.some((c) => c.title === '디지털교육'), year >= 2024, context);
		}
	}
});

test('DNUE treats HCI as an alternative to multimedia education only for 2022 entrants', () => {
	const courses = [taken('HumanComputerInteraction', 2022)];
	const major = (year: number) => rules('computer', year).evaluate({ courses, ticks: [] }).rows.find((row) => row.id === 'major')!;
	const earlier = major(2022);
	assert.equal(earlier.earned, 2);
	assert.ok(!earlier.needs.some((need) => need.label.includes('멀티미디어교육')));
	const later = major(2023);
	assert.ok(later.needs.some((need) => need.title === '멀티미디어교육'));
	assert.ok(later.review.some((text) => text.includes('심화대체') && text.includes('멀티미디어교육')));
});
