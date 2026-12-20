import assert from 'node:assert/strict';
import test from 'node:test';
import {evaluateMinor} from '../src/lib/graduation/minors.ts';
import {evaluateProgram} from '../src/lib/graduation/programs.ts';
import {minorPrograms, type Course, type MinorProgram, type Profile} from '../src/lib/graduation/model.ts';

const base: Profile = {
	year: 2025, term: 1, major: 'CS', path: 'minor', secondary: 'EE', international: false, talent: false
};
const ko = (s: string) => s;
function course(code: string, attrs: Partial<Course> = {}): Course {
	return {code, title: code, type: '전공선택', credit: 3, au: 0, semester: '2025_3', ...attrs};
}
const list = (...codes: string[]) => codes.map(code => course(code));
const evaluate = (minorProgram: MinorProgram, courses: Course[], profile: Partial<Profile> = {}) =>
	evaluateMinor({...base, ...profile, minorProgram}, courses, ko);

test('all five independent minors route through the program evaluator and require 18 credits', () => {
	for (const minorProgram of Object.keys(minorPrograms) as MinorProgram[]) {
		const [row] = evaluateProgram({...base, minorProgram}, [course('EE.30005')], ko);
		assert.equal(row.id, 'program');
		assert.equal(row.target, 18);
		assert.equal(row.earned, 0);
		assert.ok(row.needs.length);
		assert.ok(row.needs.every(n => n.options?.every(code => /^[A-Za-z]+\.\d{5}$/.test(code))));
	}
});

test('culture technology accepts only named film topics and counts replacements once', () => {
	const original = course('CTP.40042', {semester: '2019_1'});
	const changed = course('CTP.30011');
	const special = course('HSS.39921', {subtitle: '영미과학영화: 인공지능에 대한 상상'});
	const courses = [original, changed, special, course('HSS.39944', {subtitle: special.subtitle}),
		course('HSS.39921', {subtitle: '미지정'}), course('HSS.39944', {subtitle: 'SF영화: 외계세계탐험'})];
	const row = evaluate('CTP', courses);
	assert.equal(row.earned, 9);
	assert.ok(row.used.includes(changed));
	assert.ok(row.used.includes(special));
	assert.ok(!row.used.includes(original));
	assert.ok(evaluate('CTP', [], {year: 2016}).review?.length);
});

test('STP excludes research, limits the one-credit offering and recognizes STP.10010 once', () => {
	const courses = [
		course('STP.10010', {type: '기초선택'}), course('STP.49984'), course('STP.20014', {type: '개별연구'}),
		course('STP.94300', {type: '인턴십'}), course('STP.20010'), course('HSS.20000')
	];
	const row = evaluate('STP', courses);
	assert.equal(row.earned, 10);
	assert.equal(row.used.length, 4);
	assert.equal(evaluate('STP', courses, {year: 2015}).earned, 7);
});

test('legacy STP takes the semester studied into account independently of curriculum choice', () => {
	const legacy = (code: string, semester: string) => evaluate('STP', [course(code, {semester})], {year: 2012}).earned;
	assert.equal(legacy('HSS.10141', '2012_3'), 3);
	assert.equal(legacy('HSS.10141', '2013_1'), 0);
	assert.equal(legacy('HSS.20000', '2013_1'), 3);
	assert.equal(legacy('HSS.20000', '2013_3'), 0);
	assert.equal(legacy('HSS.30045', '2015_1'), 0);
	assert.equal(legacy('HSS.30045', '2015_3'), 3);
});

test('future strategy and digital humanities match only the bulletin courses, including exact legacy codes', () => {
	const courses = [...list('FSM.40001', 'GGS.50004', 'IP.40010', 'FSM.49900'), course('FSM.20001', {old: 'FSM201'})];
	assert.equal(evaluate('FSM', courses).earned, 12);
	assert.equal(evaluate('DHS', [], {year: 2023}).target, null);
	const row = evaluate('DHS', list('DHS.20011', 'DHS.40007', 'HSS.50053', 'DHS.20060'), {year: 2021, secondaryYear: 2024});
	assert.equal(row.earned, 9);
	assert.ok(row.needs.length);
});

test('economics changes in fall 2026, limits statistics and accepts historical mandatory equivalents', () => {
	const courses = list('ECN.20001', 'BTM.20010', 'MSB.30016', 'MAS.20050', 'MAS.40056', 'BTM.40011', 'BTM.40012', 'BTM.30001');
	const spring = evaluate('ECN', courses, {secondaryYear: 2026, secondaryTerm: 1});
	assert.equal(spring.earned, 12);
	assert.ok(!spring.needs[0].options?.includes('BTM.40011'));
	const fall = evaluate('ECN', courses, {secondaryYear: 2026, secondaryTerm: 3});
	assert.equal(fall.earned, 18);
	assert.equal(fall.used.length, 6);
	assert.equal(fall.needs.length, 0);
	const missing = evaluate('ECN', list('BTM.30001', 'BTM.30011', 'BTM.40002', 'BTM.40017', 'BTM.40018'));
	assert.equal(missing.earned, 12);
	assert.deepEqual(missing.needs.map(n => n.options?.[0]), ['BTM.20010', 'BTM.20011']);
});

test('2016 economics tracks quantitative, core and convergence and enforces mutually exclusive electives', () => {
	const courses = list('ECN.20001', 'ECN.20002', 'MAS.20050', 'MAS.30050', 'ECN.40015', 'MAS.40076', 'ECN.30011');
	const row = evaluate('ECN', courses, {year: 2016});
	assert.equal(row.earned, 15);
	assert.ok(row.needs.some(n => n.options?.includes('MAS.30071')));
	assert.equal(evaluate('ECN', [...courses, course('MAS.40056')], {year: 2016}).needs.length, 0);
	assert.equal(evaluate('ECN', [...courses, course('MAS.40056')], {year: 2018}).earned, 15);
	assert.equal(evaluate('ECN', [...courses, course('MAS.30071')], {year: 2016}).needs.length, 0);
});

test('surplus courses remain available after required elective groups are satisfied', () => {
	const courses = list('ECN.20001', 'ECN.20002', 'ECN.30011', 'ECN.30012', 'ECN.40002', 'ECN.40013',
		'MAS.20050', 'MAS.30071');
	const row = evaluate('ECN', courses, {year: 2016});
	assert.equal(row.earned, 18);
	assert.equal(row.used.length, 6);
	assert.equal(row.needs.length, 0);
	assert.equal(evaluate('CTP', list('CTP.30003', 'CTP.30011', 'CTP.30021', 'CTP.30071', 'CTP.30072',
		'CTP.40002', 'HSS.30024')).used.length, 6);
});
