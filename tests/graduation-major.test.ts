import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateMajor } from '../src/lib/graduation/major.ts';
import { departments, type Course, type Department, type Profile } from '../src/lib/graduation/model.ts';

const course = (code: string, credit = 3, semester = '2026_1', type = '전공선택'): Course =>
	({ code, title: code, semester, credit, type, au: 0 });

function evaluate(major: Department, courses: Course[] = [], overrides: Partial<Profile> = {}) {
	const rows = evaluateMajor({
		major, secondary: 'EE', year: 2024, term: 1, path: 'undecided',
		international: false, talent: false, ...overrides
	}, courses, ko => ko);
	const used = rows.flatMap(row => row.used);
	assert.equal(new Set(used).size, used.length, 'credit may only be allocated once');
	assert.ok(used.every(c => courses.includes(c)), 'preserve original courses');
	return rows;
}

test('all 23 departments resolve their cohort and expose all required credit categories', () => {
	assert.equal(Object.keys(departments).length, 23);
	for (const major of Object.keys(departments) as Department[]) {
		for (const spec of departments[major].cohorts) {
			const term = 'fromTerm' in spec && spec.fromTerm === 'fall' ? 3 : 1;
			const rows = evaluate(major, [], { year: spec.fromYear, term, path: 'advanced' });
			assert.deepEqual(rows.map(r => r.id), ['required', 'elective', 'research', 'advanced']);
			assert.deepEqual(rows.map(r => r.target), [spec.required, spec.elective, spec.research, spec.advanced], major);
			assert.ok(rows.every(row => row.earned === 0));
			assert.ok(rows.every(row => row.target !== null || row.review?.length));
		}
	}
	assert.equal(evaluate('BCS', [], { year: 2015 })[0].target, null);
	assert.ok(evaluate('AIS', [], { year: 2023 })[0].review?.length);
});

test('CS accepts substitutions and requires a capstone only from 2020', () => {
	const courses = [course('MAS.20075'), course('EE.30012'), course('CS.20006', 4)];
	const [required, elective] = evaluate('CS', courses, { year: 2020 });
	assert.equal(required.earned, 10);
	assert.equal(required.needs.length, 3);
	assert.equal(elective.earned, 0);
	assert.ok(elective.needs[0].options?.includes('CS.40008'));
	assert.deepEqual(evaluate('CS', courses, { year: 2019 })[1].needs, []);
});

test('a CS project used as thesis cannot also earn elective credits', () => {
	const project = course('CS.40008');
	const [, elective, research] = evaluate('CS', [project]);
	assert.equal(elective.earned, 0);
	assert.equal(research.earned, 3);
	assert.ok(research.review?.length);
	const [, withThesis] = evaluate('CS', [project, course('CS.91000')]);
	assert.equal(withThesis.earned, 3);
	assert.deepEqual(withThesis.needs, []);
	const [, withDouble, exempt] = evaluate('CS', [project], { path: 'double' });
	assert.equal(withDouble.earned, 3);
	assert.equal(exempt.target, 0);
	assert.deepEqual(exempt.needs, []);
});

test('EE choices, excess credit and old minor adjustment honor their cohort boundaries', () => {
	const courses = ['EE.20001', 'EE.20002', 'EE.20004', 'EE.20009'].map(code => course(code, 3, '2020_3', '전공필수'));
	const [before, oldElective] = evaluate('EE', courses, { year: 2017 });
	assert.equal(before.earned, 12);
	assert.equal(oldElective.earned, 0);
	const [after, elective] = evaluate('EE', courses, { year: 2018 });
	assert.equal(after.earned, 9);
	assert.equal(elective.earned, 3);
	assert.equal(evaluate('EE', courses, { year: 2015, path: 'minor' })[1].target, 29);
	assert.equal(evaluate('EE', courses, { year: 2015 })[1].target, 35);
});

test('MSB switches its third requirement and seminar alternatives in fall 2026', () => {
	const courses = [course('BTM.20001'), course('BTM.93001', 1)];
	const [spring, , oldResearch] = evaluate('MSB', courses, { year: 2026, term: 1 });
	const [fall, , research] = evaluate('MSB', courses, { year: 2026, term: 3 });
	assert.equal(spring.earned, 0);
	assert.equal(fall.earned, 3);
	assert.equal(oldResearch.earned, 0);
	assert.equal(research.earned, 1);
	assert.equal(evaluate('MSB', [course('MSB.20000')])[0].earned, 3);
});

test('the AI transition checks semester taken and limits replacement to one course', () => {
	const spring = course('EE.20001', 3, '2026_1', '전공필수');
	const fall = course('EE.20002', 3, '2026_3', '전공필수');
	assert.equal(evaluate('AIS', [spring, fall], { year: 2025 })[0].earned, 3);
	assert.equal(evaluate('AIS', [fall], { year: 2025 })[0].earned, 0);
	assert.equal(evaluate('AIC', [course('CS.40700')], { year: 2026, term: 3 })[0].earned, 3);
	const graduate = (code: string, semester: string) =>
		evaluate('AIC', [course(code, 3, semester, '선택(석/박사)')], { year: 2025 })[1].earned;
	assert.deepEqual(['2026_1', '2026_3', '2027_1'].map(term => graduate('CS.50706', term)), [3, 3, 0]);
	assert.deepEqual(['2026_1', '2026_3'].map(term => graduate('CS.50705', term)), [3, 0]);
});

test('AX needs its six required courses and caps outside electives without assuming approvals', () => {
	const core = ['FX.20001', 'AX.20001', 'AX.20002', 'AX.30001', 'AX.40001', 'AX.40002'];
	const courses = [...core.map(code => course(code, 3, '2026_3', '전공')),
		course('AX.40021'), course('CoE.20001'), course('CoE.20002'), course('CoE.20003'),
		course('AX.91100', 3), course('URP.91100', 3), course('CS.30703'), course('AX.91000', 3, '2026_3', '졸업연구')];
	const [required, elective, research] = evaluate('AX', courses, { year: 2025 });
	assert.deepEqual([required.earned, required.needs], [18, []]);
	assert.equal(elective.earned, 3 + 6 + 4);
	assert.ok(elective.review?.some(note => note.includes('멘토교수')));
	assert.equal(research.earned, 3);
	assert.ok(!required.review?.length);
	const withoutLab = courses.filter(c => c.code !== 'AX.40002');
	assert.ok(evaluate('AX', withoutLab, { year: 2025 })[0].review?.some(note => note.includes('2028')));
	assert.ok(evaluate('AX', [], { year: 2024 })[0].review?.length);
	// Only AI departments insist on CoE major electives.
	const basic = [course('CoE.20002', 3, '2024_3', '기초선택')];
	assert.deepEqual((['AX', 'AIC', 'CS'] as const).map(major => evaluate(major, basic, { year: 2025 })[1].earned), [0, 0, 3]);
	const own = Array.from({ length: 12 }, (_, index) => course('AX.400' + (30 + index)));
	const [, full, , advanced] = evaluate('AX', own, { year: 2026, path: 'advanced' });
	assert.deepEqual([full.earned, advanced.earned], [24, 12]);
	assert.ok(!full.review?.length);
	assert.equal(evaluate('AIF', [course('AX.40021')], { year: 2026 })[1].earned, 3);
});

test('PH seminar credits repeat and canonical options use the new codes', () => {
	const [, , partial] = evaluate('PH', [course('PH.93002', 1)]);
	assert.equal(partial.earned, 1);
	assert.deepEqual(partial.needs.map(n => n.options), [['PH.91000'], ['PH.93002']]);
	const [, , done] = evaluate('PH', [course('PH.91000'), course('PH.93002', 1), course('PH.93002', 1, '2025_3')]);
	assert.equal(done.earned, 5);
	assert.deepEqual(done.needs, []);
});

test('research exemptions preserve department-specific seminars and separate chemistry courses', () => {
	const double = { path: 'double' } as const;
	const [, elective, chemistry] = evaluate('CH', [course('CH.91101', 1)], double);
	assert.equal(chemistry.target, 0);
	assert.equal(chemistry.earned, 0);
	assert.equal(elective.earned, 1);
	assert.deepEqual(chemistry.needs[0].options, ['CH.93000']);
	assert.equal(evaluate('SSE', [], double)[2].target, 1);
	assert.equal(evaluate('IE', [], { international: true })[2].target, 3);
	assert.equal(evaluate('IE')[2].target, 4);
});

test('MAS has a combined thesis alternative and capped external electives', () => {
	const courses = ['MAS.40091', 'MAS.91100', 'MAS.91100'].map((code, i) => course(code, i === 0 ? 2 : 1));
	const [, , research] = evaluate('MAS', courses);
	assert.equal(research.earned, 3);
	assert.equal(research.needs.length, 0);
	const [, elective] = evaluate('MAS', ['EE.20004', 'PH.20031', 'PH.20012', 'PH.20021', 'PH.30001'].map(code => course(code)));
	assert.equal(elective.earned, 9);
	assert.equal(elective.used.filter(c => ['EE.20004', 'PH.20031'].includes(c.code)).length, 1);
});

test('TS groups count credits, and NQE changes its designated set in 2026', () => {
	const [ts] = evaluate('TS', [course('TS.20011'), course('TS.20021', 4)]);
	assert.equal(ts.earned, 7);
	assert.ok(ts.needs[0].label.includes('6학점'));
	assert.ok(ts.needs[1].label.includes('8학점'));
	assert.equal(evaluate('NQE', [], { year: 2025 })[0].target, 25);
	const [nqe, elective] = evaluate('NQE', [course('NQE.20001')], { year: 2026 });
	assert.equal(nqe.target, 12);
	assert.equal(elective.earned, 3);
	assert.ok(elective.needs[0].label.includes('3과목'));
	assert.ok(!elective.needs[0].options?.includes('NQE.20001'));
});

test('advanced allocation keeps lower-level electives out and never reuses credits', () => {
	const courses = [course('CS.30500'), ...Array.from({ length: 9 }, (_, index) => course('CS.2002' + index)),
		...Array.from({ length: 4 }, (_, index) => course('CS.4001' + index))];
	const [, elective, , advanced] = evaluate('CS', courses, { path: 'advanced' });
	assert.equal(elective.earned, 30);
	assert.equal(advanced.earned, 12);
	assert.ok(advanced.used.every(c => c.code.startsWith('CS.4')));
});

test('courses from the bulletin without an observed offering still satisfy explicit codes', () => {
	const bulletin = (code: string) => course(code, 3, '2026_3', '전공');
	const [required, , research] = evaluate('AIC', ['FX.20001', 'AIC.20000', 'AIC.20101', 'AIC.91000'].map(bulletin),
		{ year: 2026 });
	assert.equal(required.earned, 9);
	assert.equal(research.earned, 3);
	const [, elective] = evaluate('AIF', ['AIC.20000', 'AIS.20001', 'AIC.91000'].map(bulletin), { year: 2026 });
	assert.equal(elective.earned, 6);
	assert.equal(evaluate('SSE', [bulletin('SS.40021')])[1].earned, 3);
});

test('CBE accepts a transition substitute but does not duplicate the replaced course', () => {
	const old = course('CBE.20021', 3, '2024_3');
	const replacement = course('CBE.30022', 3, '2025_3');
	assert.equal(evaluate('CBE', [replacement])[0].earned, 3);
	const [required, elective, , advanced] = evaluate('CBE', [old, replacement], { path: 'advanced' });
	assert.equal(required.earned, 3);
	assert.equal(elective.earned, 0);
	assert.ok(advanced.needs[0].options?.includes('CBE.30011'));
});

test('BCS caps individual study per term and CS caps elective research across departments', () => {
	const [, , bcs] = evaluate('BCS', [course('BCS.91100', 2), course('BCS.91100', 1)]);
	assert.equal(bcs.earned, 1);
	const [, cs] = evaluate('CS', [course('URP.91100', 3), course('EE.91100', 1), course('CS.91100', 1)]);
	assert.equal(cs.earned, 4);
});
