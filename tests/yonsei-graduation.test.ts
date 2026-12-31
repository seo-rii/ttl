import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type { Catalog } from '../src/lib/core/types.ts';
import { SchoolRules, outstanding } from '../src/lib/graduation/school/evaluate.ts';
import type { Graduation } from '../src/lib/graduation/school/format.ts';
import { pathsOf, toCourse } from '../src/lib/graduation/school/storage.ts';

const graduation: Graduation = JSON.parse(readFileSync('src/schools/yonsei/graduation.json', 'utf8'));
const courses = ['2026_1', '2026_3'].flatMap((term) => {
	const { data, deptMap }: Catalog = JSON.parse(readFileSync(`static/yonsei/ko/result_${term}.json`, 'utf8'));
	return data.flatMap((lecture) => toCourse(lecture, deptMap, term) ?? []);
});

function check(department: string, ids: string[] = [], year = 2026, path = 'single', second = '') {
	const rules = new SchoolRules(graduation, { department, year, path, second }, (ko) => ko);
	const plan = ids.map((id) => {
		const [code, semester] = id.split('/');
		const course = courses.find((c) => c.code === code);
		assert.ok(course, code);
		return semester ? { ...course, semester } : course;
	});
	const report = rules.evaluate({ courses: plan, ticks: [] });
	const row = (id: string) => {
		const found = report.rows.find((r) => r.id === id);
		assert.ok(found, id);
		return found;
	};
	return { report, row };
}

test('Yonsei counts chapel once per term, retakes once across terms and RC by admission year', () => {
	const { report, row } = check('korean', [
		'YCA1005/2025_1', 'YCA1006/2025_3', 'YCA1005', 'YCA1005', 'YCA1007', 'YCA1006',
		'YCB1101/2025_1', 'YCB1101', 'YCA1102', 'UCR1007', 'UCR1015'
	]);
	assert.equal(report.total, 10);
	assert.equal(report.totalTarget, 135);
	assert.equal(row('chapel').earned, 2);
	assert.ok(!outstanding(row('chapel')));
	const sameTerm = check('korean', ['YCA1005', 'YCA1007', 'YCA1009']);
	assert.equal(sameTerm.row('chapel').earned, 0.5);
	assert.equal(sameTerm.report.total, 0.5);
	assert.ok(outstanding(sameTerm.row('chapel')));
	assert.equal(row('writing').earned, 3);
	assert.equal(row('christianity').earned, 3);
	assert.equal(row('rc').earned, 2);
	assert.equal(check('korean', [], 2022).row('rc').target, 1);
	assert.equal(check('korean', [], 2023).row('rc').target, 2);
});

test('Yonsei business shares accounting with one of eight general areas, but totals it only once', () => {
	const ids = ['BIZ1101', 'UCE1107', 'UCB1103', 'YCF1301', 'UCI1124', 'UCD1105', 'ECO1002', 'YCS1003'];
	const { report, row } = check('business', [...ids, 'BIZ3108', 'BIZ3109']);
	assert.equal(report.totalTarget, 126);
	assert.equal(report.total, 30);
	assert.equal(row('major.required').target, 27);
	assert.equal(row('major.required').earned, 6);
	assert.equal(row('major.elective').target, 21);
	assert.equal(row('major.elective').earned, 3);
	assert.equal(row('upper').earned, 6);
	assert.equal(row('areas').earned, 24);
	assert.ok(!outstanding(row('areas')));
	assert.equal(row('info').earned, 3);
	assert.equal(row('intro-econ').earned, 3);
	assert.equal(row('intro-stats').earned, 0);
	const repeated = check('business', [...ids.slice(0, -1), 'YCD1104']);
	assert.equal(repeated.row('areas').earned, 24);
	assert.ok(outstanding(repeated.row('areas')));
	assert.equal(repeated.row('info').earned, 0);
});

test('Yonsei commerce distinguishes economics foundations, mandatory statistics and excluded introductions', () => {
	const { row } = check('economics', ['ECO1002', 'STA1001', 'STA1002', 'STA2105', 'ECO1003']);
	assert.equal(row('areas').earned, 3);
	assert.equal(row('intro-stats').earned, 3);
	assert.equal(row('major.required').earned, 9);
	assert.equal(row('major.required').target, 24);
	assert.equal(check('economics', [], 2024).row('major.required').target, 15);
	assert.equal(check('statistics', [], 2024).row('major.required').target, 18);
	assert.equal(check('statistics', [], 2025).row('major.required').target, 21);
});

test('Yonsei advanced computing separates foundations from older requirements and other departments', () => {
	const { row, report } = check('cs', [
		'CAS1103', 'CAS2103', 'MAT2011', 'CAS3101', 'CAS3102', 'MAT1011', 'PHY1011', 'CHE1011', 'YCS1003', 'UCE1107'
	]);
	assert.equal(report.totalTarget, 130);
	assert.equal(row('major.required').target, 30);
	assert.equal(row('major.required').earned, 12);
	assert.equal(row('major.elective').earned, 3);
	assert.equal(row('calculus').earned, 3);
	assert.equal(row('laboratory').earned, 6);
	assert.equal(row('areas').earned, 3);
	assert.equal(row('areas').target, 15);
	assert.equal(check('cs', [], 2024).row('major.required').target, 24);
	assert.equal(check('cs', ['BIZ3108'], 2026, 'double', 'business').row('second').earned, 3);
	assert.equal(check('cs', [], 2026, 'double', 'business').row('second').target, 48);
	assert.equal(check('cs', [], 2026, 'double', 'business').row('major.elective').target, 18);
	const second = check('business', ['CAS2103', 'CAS1102', 'CAS3101'], 2025, 'double', 'cs');
	assert.equal(second.row('second').target, 36);
	assert.equal(second.row('second').earned, 9);
	assert.ok(!outstanding(second.row('second.required')));
});

test('Yonsei counts engineering common courses, designated electives and the secondary requirements', () => {
	const { row } = check('mechanical', ['MEU2600', 'MAT2016', 'MEU3650', 'PHY1011', 'CHE1011', 'ENG1108']);
	assert.equal(row('major.required').target, 30);
	assert.equal(row('major.required').earned, 6);
	assert.equal(row('major.elective').target, 36);
	assert.equal(row('major.elective').earned, 3);
	assert.equal(row('laboratory').earned, 6);
	assert.equal(row('info').earned, 3);
	const minor = check('business', ['MEU2600', 'MEU2610', 'MEU2650'], 2026, 'minor', 'mechanical');
	assert.equal(minor.row('second').target, 21);
	assert.equal(minor.row('second').earned, 9);
	assert.ok(!outstanding(minor.row('second.minor-core')));
});

test('Yonsei preserves distinct history tracks, social work service, pharmacy and human ecology exceptions', () => {
	assert.equal(check('history-korea').row('major.required').target, 11);
	assert.equal(check('history-west').row('major.required').target, 10);
	const social = check('social-work', ['UCR1007', 'UCI2001']);
	assert.equal(social.report.total, 2);
	assert.ok(!outstanding(social.row('rc')));
	assert.equal(social.row('service').earned, 1);
	assert.equal(check('clothing', ['BIZ3108']).row('upper').target, 36);
	assert.equal(check('clothing', ['BIZ3108']).row('upper').earned, 0);
	const pharmacy = check('pharmacy', ['PHM1001']);
	assert.equal(pharmacy.report.totalTarget, 225);
	assert.equal(pharmacy.row('major.required').target, 125);
	assert.equal(pharmacy.row('major.required').earned, 1);
	assert.ok(!pharmacy.report.rows.some((row) => row.id === 'upper'));
	assert.deepEqual(pathsOf(graduation, { department: 'pharmacy', year: 2026 }), ['single']);
});

test('Yonsei keeps the two semiconductor curricula and sports requirements separate', () => {
	const system = check('system', ['SYS2105', 'SYS2106', 'SYS3204']);
	assert.equal(system.row('major.required').target, 51);
	assert.equal(system.row('major.required').earned, 6);
	assert.equal(system.row('major.elective').earned, 3);
	assert.equal(system.row('major.elective').needs.length, 0);
	const interdisciplinary = check('semiconductor', ['SYS2106', 'SIT1014', 'SCT3303']);
	assert.equal(interdisciplinary.row('major.required').target, 43);
	assert.equal(interdisciplinary.row('major.required').earned, 4);
	assert.equal(interdisciplinary.row('rc').target, 1);
	assert.ok(!interdisciplinary.report.rows.some((row) => row.id === 'writing'));
	const sports = check('sports', ['SLS1201', 'SLS4102', 'SLS4202']);
	assert.equal(sports.row('major.required').earned, 5);
	assert.ok(!sports.report.rows.some((row) => row.id === 'upper'));
	assert.ok(sports.report.conditions.some((c) => c.id === 'score'));
});
