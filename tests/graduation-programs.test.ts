import assert from 'node:assert/strict';
import test from 'node:test';
import {evaluateProgram} from '../src/lib/graduation/programs.ts';
import {departments, type Course, type Department, type Profile} from '../src/lib/graduation/model.ts';

const profile: Profile = {
	year: 2023, term: 1, major: 'PH', path: 'minor', secondary: 'CS', international: false, talent: false
};
const ko = (label: string) => label;
const course = (code: string, credit = 3): Course => ({
	code, title: code, semester: '2026_1', credit, au: 0, type: '전공선택'
});
const list = (...codes: string[]) => codes.map(code => course(code));
const evaluate = (options: Partial<Profile>, courses: Course[] = []) => evaluateProgram({...profile, ...options}, courses, ko)[0];

test('secondary curricula cover each available department and exclude SSE, the home department and unknown terms', () => {
	for (const secondary of Object.keys(departments) as Department[]) {
		for (const path of ['minor', 'double'] as const) {
			const row = evaluate({secondary, path, year: 2026});
			if (secondary === 'PH' || secondary === 'SSE') {
				assert.equal(row.target, null);
				assert.ok(row.review?.length);
			} else assert.ok(row.target && row.target >= (path === 'double' ? 40 : 18), secondary);
		}
	}
	assert.equal(evaluate({secondary: 'TS', year: 2020}).target, null);
	assert.equal(evaluate({secondary: 'TS', year: 2020, secondaryYear: 2023}).target, 18);
	assert.deepEqual(evaluateProgram({...profile, path: 'advanced'}, [], ko), []);
});

test('CS minor requires 15 core credits, while double majors from 2020 also require a capstone', () => {
	const courses = list('MAS.20075', 'CS.20006', 'CS.30000', 'CS.30101', 'CS.30200', 'CS.30300');
	courses[2].credit = 4;
	assert.equal(evaluate({}, courses).needs.length, 0);
	const old = evaluate({year: 2019, path: 'double'}, courses);
	assert.equal(old.needs.length, 0);
	assert.equal(old.earned, 19);
	const current = evaluate({year: 2019, secondaryYear: 2020, path: 'double'}, courses);
	assert.ok(current.needs.some(n => n.options?.includes('CS.40008')));
	const capstone = course('CS.40008');
	const completed = evaluate({path: 'double'}, [...courses, capstone]);
	assert.equal(completed.needs.length, 0);
	assert.equal(completed.earned, 22);
	assert.equal(completed.used.filter(c => c === capstone).length, 1);
});

test('secondary catalog year and term change subject lists independently of admission', () => {
	const old = evaluate({secondary: 'MSB', secondaryYear: 2026, secondaryTerm: 1});
	const current = evaluate({secondary: 'MSB', secondaryYear: 2026, secondaryTerm: 3});
	assert.ok(old.needs[0].options?.includes('BTM.30051'));
	assert.ok(current.needs[0].options?.includes('BTM.20001'));
	const nqe = evaluate({secondary: 'NQE', path: 'double', secondaryYear: 2026});
	assert.equal(nqe.target, 40);
	assert.ok(nqe.review?.some(message => message.includes('39')));
	assert.ok(nqe.needs.some(n => n.options?.length === 9));
});

test('minor subject constraints apply even with sufficient credits', () => {
	const ee = evaluate({secondary: 'EE'}, list('EE.20001', 'EE.20002', 'EE.20004', 'EE.40005', 'EE.40063', 'EE.40065', 'EE.40073'));
	assert.equal(ee.earned, 21);
	assert.deepEqual(ee.needs.map(n => n.options), [['EE.30005']]);
	const cbe = list('CBE.20001', 'CBE.20002', 'CBE.20003');
	assert.equal(evaluate({secondary: 'CBE'}, cbe).needs.length, 0);
	assert.ok(evaluate({secondary: 'CBE', secondaryYear: 2025}, cbe).needs.some(n => n.options?.includes('CBE.30022')));
});

test('flexible major needs two other organizations and excludes general coursework', () => {
	const courses = [...list('MSB.20000', 'BTM.20004', 'PH.30051'), {...course('CH.10003'), type: '기초선택'}];
	const row = evaluate({path: 'flexible'}, courses);
	assert.equal(row.earned, 6);
	assert.equal(row.needs.length, 1);
	assert.equal(evaluate({path: 'flexible'}, [...courses, course('CE.20012')]).needs.length, 0);
});

test('AI separates designated fields, excludes prerequisites, checks topics and caps equivalent electives', () => {
	const courses = list('CS.20006', 'IE.30043', 'CS.30702', 'CS.40705', 'AIS.40006', 'EE.40035', 'IE.20041');
	const partial = evaluate({path: 'ai'}, courses);
	assert.equal(partial.earned, 12);
	assert.equal(partial.needs.length, 2);
	assert.ok(!partial.needs[0].options?.includes('CS.40704'));
	const topic = {...course('EE.49904'), subtitle: '시각인식개론'};
	const row = evaluate({path: 'ai'}, [...courses, course('CS.40804'), topic]);
	assert.equal(row.earned, 18);
	assert.deepEqual(row.needs, []);
	assert.ok(row.used.includes(topic));
	assert.equal(evaluate({path: 'ai'}, [course('EE.49904')]).earned, 0);
	assert.equal(evaluate({path: 'ai'}, [{...course('EE.49904'), subtitle: '002'}]).earned, 3);
});

test('MS.40015 fills a single semiconductor requirement and can move when an alternative is available', () => {
	const courses = list('EE.20011', 'MS.40015', 'EE.30009', 'EE.40064', 'EE.40067');
	const row = evaluate({path: 'semiconductor'}, courses);
	assert.equal(row.earned, 15);
	assert.equal(row.used.filter(c => c === courses[1]).length, 1);
	assert.ok(!row.needs[0].options?.includes('MS.40015'));
	assert.equal(evaluate({path: 'semiconductor'}, [...courses, course('EE.30062')]).earned, 18);
});

test('AI college transition applies to the semester studied and caps external CS double-major credits', () => {
	const courses = list('FX.20001', 'AIC.20000', 'CS.30706');
	assert.equal(evaluate({secondary: 'AIC'}, courses).needs.length, 0);
	courses[2].semester = '2026_3';
	assert.ok(evaluate({secondary: 'AIC'}, courses).needs.some(n => n.options?.includes('AIC.20100')));
	const row = evaluate({secondary: 'AIC', path: 'double'}, [
		...courses, ...list('AIC.20100', 'CS.30704', 'CS.30707', 'CS.40701', 'CS.40703')
	]);
	assert.equal(row.earned, 19);
	const graduate = {...course('CS.50700'), type: '선택(석/박사)', semester: '2026_3'};
	assert.equal(evaluate({secondary: 'AIC', path: 'double'}, [graduate]).earned, 3);
});

test('an AX minor is its six required courses and a double major adds 24 elective credits', () => {
	const core = list('FX.20001', 'AX.20001', 'AX.20002', 'AX.30001', 'AX.40001', 'AX.40002');
	const electives = Array.from({length: 9}, (_, index) => course('AX.4002' + index));
	const minor = evaluate({secondary: 'AX'}, [...core, ...electives]);
	assert.deepEqual([minor.target, minor.earned, minor.needs, minor.used], [18, 18, [], core]);
	const partial = evaluate({secondary: 'AX'}, [...core.slice(0, 5), ...electives]);
	assert.equal(partial.earned, 15);
	assert.deepEqual(partial.needs.map(n => n.options), [['AX.40002']]);
	const double = evaluate({secondary: 'AX', path: 'double'}, [...core, ...electives.slice(0, 8)]);
	assert.deepEqual([double.target, double.earned, double.needs], [42, 42, []]);
	// The note about the 2028 courses stays until both are taken.
	const lab = (row: typeof minor) => !!row.review?.some(note => note.includes('2028'));
	const partialDouble = evaluate({secondary: 'AX', path: 'double'}, core.slice(0, 5));
	assert.deepEqual([minor, double, partial, partialDouble].map(lab), [false, false, true, true]);
	// Within the College of AI, one AX elective replaces the shared FX.20001.
	for (const [path, count] of [['minor', 1], ['double', 9]] as const) {
		const home = {major: 'AIC', secondary: 'AX', year: 2025, path} as const;
		const short = evaluate(home, [...core.slice(1), ...electives.slice(0, count - 1)]);
		assert.deepEqual([short.earned, short.needs], [short.target! - 3, []]);
		assert.equal(evaluate(home, [...core.slice(1), ...electives.slice(0, count)]).earned, short.target);
	}
	const reverse = evaluate({major: 'AX', secondary: 'AIC', year: 2025}, []);
	assert.ok(!reverse.needs.some(n => n.options?.includes('FX.20001')));
});

test('TS older minor includes readings only and the double requires all twelve courses', () => {
	const [readings, labs] = departments.TS.requiredGroups;
	const courses = [...list(...readings.of), ...labs.of.map(code => course(code, 4))];
	assert.equal(evaluate({year: 2022, secondary: 'TS'}, courses).earned, 18);
	assert.equal(evaluate({year: 2023, secondary: 'TS'}, courses).earned, 42);
	const row = evaluate({secondary: 'TS', path: 'double'}, courses.slice(1));
	assert.equal(row.earned, 39);
	assert.deepEqual(row.needs[0].options, [courses[0].code]);
});
