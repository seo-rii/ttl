import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { fromLecture, matchCourses, type Offering } from '../src/lib/graduation/catalog.ts';
import { defaultProfile, outstanding, programKey, simulate } from '../src/lib/graduation/simulator.ts';
import { parsePlan } from '../src/lib/graduation/storage.ts';
import { departments, type Course, type Department, type Profile } from '../src/lib/graduation/model.ts';
import type { Catalog } from '../src/lib/core/types.ts';

const taken = (code: string, credit = 3, semester = '2025_1', type = '전공선택'): Course =>
	({ code, title: code, type, credit, semester, au: 0 });
function run(courses: Course[], profile: Partial<Profile> = {}) {
	const report = simulate({ ...defaultProfile, ...profile }, courses, ko => ko);
	const counted = report.rows.flatMap(row => row.used);
	assert.equal(counted.length, new Set(counted).size);
	return { ...report, row: (id: string) => report.rows.find(row => row.id === id)! };
}

const archive: Catalog = JSON.parse(readFileSync(new URL('../static/ko/result_2025_1.json', import.meta.url), 'utf8'));
const core = departments.CS.requiredCourses.allOf.map(code => fromLecture(archive.data.find(c => c.code === code)!, '2025_1')!);

test('total and required credit deficits remain independent with real CS courses', () => {
	const transcript = [...core.slice(0, -1), taken('FREE1', 61, '2023_1', '자유선택'), taken('FREE2', 61, '2024_1', '자유선택')];
	const before = run(transcript);
	assert.equal(before.remaining, 1);
	assert.equal(before.row('required').earned, 15);
	assert.deepEqual(before.row('required').needs[0].options, ['CS.30300']);
	const after = run([...transcript, core.at(-1)!]);
	assert.equal(after.total, 141);
	assert.equal(after.remaining, 0);
	assert.equal(outstanding(after.row('required')), false);
	assert.ok(outstanding(after.row('elective')));
});

test('CS required courses go to the CS double major before optional MAS cross-credit', () => {
	for (const courses of [core, [...core].reverse()]) {
		const report = run(courses, { major: 'MAS', path: 'double', secondary: 'CS' });
		assert.equal(report.total, 19);
		assert.equal(report.row('program').earned, 19);
		assert.equal(report.row('elective').earned, 0);
		assert.equal(report.row('research').target, 0);
		assert.equal(report.row('hss').target, 12);
	}
	assert.equal(run(core, { major: 'MAS' }).row('elective').earned, 6);
});

test('an AX double major uses the 2025 rules for older students and says where they come from', () => {
	const courses = ['FX.20001', 'AX.20001', 'AX.20002', 'AX.30001', 'AX.40001', 'AX.40002', 'AX.40021'].map(code => taken(code));
	for (const year of [2023, 2026]) {
		const report = run(courses, { year, major: 'ME', path: 'double', secondary: 'AX' });
		assert.deepEqual([report.row('program').target, report.row('program').earned], [42, 21]);
		assert.equal(report.row('research').target, 0);
		assert.ok(report.review.some(note => note.includes('학과 홈페이지')));
		assert.ok(report.review.some(note => note.includes('6학점')));
	}
	const home = run([taken('MAS.10009', 3, '2025_1', '기초선택')], { year: 2025, major: 'AX', path: 'double', secondary: 'ME' });
	assert.equal(home.row('basicElective').target, 3);
	assert.equal(outstanding(home.row('basicElective')), false);
	assert.deepEqual(run([], { year: 2025, major: 'AX' }).row('basicElective').needs[0].options, ['MAS.10010', 'MAS.10009']);
	assert.ok(!run([], { major: 'ME' }).review.some(note => note.includes('AX')));
});

test('AI departments count six CoE elective credits for the home major only and say where the rule is', () => {
	const coe = ['단백질과 인공지능', '스타트업 설계 및 실습', '스마트 팩토리'].map(subtitle => ({ ...taken('CoE.49901'), subtitle }));
	const noted = (report: ReturnType<typeof run>) => report.rows.some(row => row.review?.some(note => note.includes('CoE')));
	for (const major of ['AIC', 'AIS', 'AIF'] as const) {
		for (const path of ['undecided', 'advanced', 'double'] as const) {
			const report = run(coe, { year: 2025, major, path, secondary: 'MAS' });
			assert.deepEqual([report.row('elective').earned, noted(report)], [6, true]);
			assert.equal(report.row('advanced')?.earned ?? 0, 0);
		}
		assert.equal(noted(run([], { year: 2025, major })), false);
		for (const path of ['double', 'minor'] as const) {
			const report = run(coe, { year: 2025, major: 'MAS', path, secondary: major });
			assert.deepEqual([report.row('program').earned, noted(report)], [0, false]);
		}
	}
	assert.equal(run(coe, { year: 2025, major: 'AX' }).row('elective').earned, 6);
	assert.equal(run(coe, { year: 2025, major: 'MAS', path: 'double', secondary: 'AX' }).row('program').earned, 0);
});

test('AI departments count outside courses up to level 5 when undergraduates can take them for credit', () => {
	const graduate = (code: string, semester = '2025_1') => taken(code, 3, semester, '선택(석/박사)');
	const list = (...codes: string[]) => codes.map(code => graduate(code));
	/** Credits as a home major, a double major and a minor. */
	const earned = (major: Department, courses: Course[]) => [
		run(courses, { year: 2025, major }).row('elective').earned,
		...(['double', 'minor'] as const).map(path =>
			run(courses, { year: 2025, major: 'MAS', path, secondary: major }).row('program').earned)
	];
	const cs = list('CS.50100', 'CS.50408', 'CS.50700', 'CS.50706');
	const ee = list('EE.50011', 'EE.50034', 'EE.50063', 'EE.50081', 'EE.59900');
	const ai = list('AIC.50000', 'AIC.50201', 'AIS.50005', 'AX.50001');
	const liberalArts = [taken('GCT.50001', 3, '2025_1', '전공필수'), graduate('HSS.50010')];

	assert.deepEqual(earned('AIC', cs.slice(0, 2)), [6, 6, 0]);
	assert.deepEqual(earned('AIC', [...cs, taken('CS.30101')]), [12, 10, 0]);
	// The rule has no end date, unlike the transition list that names some of the same courses.
	for (const code of ['CS.50705', 'CS.50706']) assert.deepEqual(earned('AIC', [graduate(code, '2027_3')]), [3, 3, 0]);
	assert.deepEqual(earned('AIC', [...list('CS.60700', 'CS.50050', 'IS.50001'), ...ee]), [0, 0, 0]);

	assert.deepEqual(earned('AIS', ee), [15, 15, 15]);
	assert.deepEqual(earned('AIS', [taken('EE.50005', 3, '2014_3', '전공필수'), ...list('EE.50012', 'EE.60022'), ...cs]), [0, 0, 0]);

	assert.deepEqual(earned('AIF', [...ai, taken('AIC.20100')]), [12, 12, 0]);
	assert.deepEqual(earned('AIF', liberalArts), [6, 6, 0]);
	assert.deepEqual(earned('AIF', [...ai, ...liberalArts, taken('STP.30012'), taken('CTP.40041')]), [18, 18, 0]);
	assert.deepEqual(earned('AIF', [...list('AX.50002', 'AIC.60100', 'STP.50050', 'HSS.50012', 'GCT.60011'), ...cs, ...ee,
		taken('GFS.50001', 1.5, '2025_1', '전공필수'), taken('STP.10010', 3, '2025_1', '기초선택'), taken('ECN.20001')]), [0, 0, 0]);

	// Advanced credit still needs courses of the department itself.
	for (const [major, courses] of [['AIC', cs], ['AIS', ee], ['AIF', ai]] as const) {
		assert.equal(run(courses, { year: 2025, major, path: 'advanced' }).row('advanced').earned, 0);
	}
	const old = fromLecture(archive.data.find(c => c.old === 'CS570')!, '2025_1')!;
	assert.deepEqual([old.type, ...earned('AIC', [old])], ['선택(석/박사)', 3, 3, 0]);
});

test('older students opting into advanced or flexible majors use the newer degree rules', () => {
	const before = run([], { year: 2015 });
	assert.equal(before.totalTarget, 132);
	assert.equal(before.row('elective').target, 24);
	for (const path of ['advanced', 'flexible'] as const) {
		const after = run([], { year: 2015, path });
		assert.equal(after.totalTarget, 138);
		assert.equal(after.row('elective').target, 30);
		assert.ok(after.review.some(message => message.includes('2016')));
	}
});

test('repeated courses, combined physics and PE conversion affect totals only once', () => {
	const pe = { ...taken('HSS.10040', 0, '2019_3', '교양필수(체육)'), au: 2 };
	const report = run([pe, taken('PH.10071', 4), taken('PH.10041'), taken('PH.10051', 1),
		taken('CS.40700'), taken('CS.30703', 3, '2026_3'), taken('CS.20004', 4, '2023_3'), core[0]], { year: 2022 });
	assert.equal(report.total, 12);
	assert.equal(report.convertedCredits, 2);
	assert.equal(report.row('basic').earned, 4);
	assert.equal(report.row('required').earned, 3);
	assert.equal(report.row('elective').earned, 3);
	assert.equal(run([pe], { year: 2023 }).total, 0);
});

test('different topics and research terms are repeatable within the credit limits', () => {
	const topics = ['A', 'B', 'C', 'A', 'D', 'E'].map(subtitle => ({ ...taken('CS.49900'), subtitle }));
	assert.equal(run(topics).total, 12);
	assert.equal(run(topics, { path: 'double' }).total, 12);
	assert.equal(run([...topics, taken('ME.49901')], { path: 'double' }).total, 15);
	const urp = ['2023_1', '2024_1', '2025_1'].map(term => taken('URP.91100', 3, term, '개별연구'));
	assert.equal(run(urp).total, 6);
});

test('search keeps historical credits, old codes, titles and the selected semester', () => {
	const variants: Offering[] = [
		{ ...core[1], english: 'Data Structures', semesters: ['2025_1'] },
		{ ...core[1], credit: 4, semesters: ['2020_3'] }
	];
	for (const q of ['데이터 구조', 'CS206', 'cs.20006', 'CS 20006', 'data structures']) {
		assert.deepEqual(matchCourses(variants, q, '', '').map(c => c.credit), [3]);
	}
	assert.equal(matchCourses(variants, 'CS206', '2020_3', '')[0].credit, 4);
	assert.deepEqual(matchCourses(variants, '', '2021_3', ''), []);
	assert.deepEqual(matchCourses(variants, '', '', '', ['CS.30300']), []);
	assert.equal(fromLecture({ ...archive.data[0], type: '논문연구' }, '2025_1'), null);
});

test('saved plans reject damaged settings and numeric strings without throwing', () => {
	const plan = { profile: defaultProfile, courses: core };
	assert.deepEqual(parsePlan(JSON.stringify(plan)), JSON.parse(JSON.stringify(plan)));
	assert.equal(parsePlan(JSON.stringify({ ...plan, profile: { ...defaultProfile, year: 2027 } })), null);
	assert.equal(parsePlan(JSON.stringify({ ...plan, courses: [{ ...core[0], credit: '3' }] })), null);
	assert.equal(parsePlan('{'), null);
});

test('a course explicitly moved to AI is no longer assigned to HSS and the preference is local to that path', () => {
	const ai: Profile = { ...defaultProfile, path: 'ai' };
	const hss = taken('HSS.20130', 3, '2026_1', '인문사회선택(사회-핵심)');
	const preferred = { ...hss, preferredProgram: programKey(ai) };
	const before = run([hss], ai);
	const after = run([preferred], ai);
	assert.equal(before.total, after.total);
	assert.equal(before.row('hss').earned, 3);
	assert.equal(before.row('program').earned, 0);
	assert.equal(after.row('hss').earned, 0);
	assert.equal(after.row('program').earned, 3);
	assert.equal(run([preferred], { path: 'advanced' }).row('hss').earned, 3);
});

test('the chosen minor curriculum handles the 2026 fall change separately from admission', () => {
	const economics: Profile = { ...defaultProfile, path: 'minor', minorProgram: 'ECN', secondaryYear: 2026 };
	const courses = [taken('BTM.20010'), taken('BTM.20011'), taken('BTM.40011')];
	const spring = run(courses, { ...economics, secondaryTerm: 1 });
	const fall = run(courses, { ...economics, secondaryTerm: 3 });
	assert.equal(spring.row('program').earned, 6);
	assert.equal(fall.row('program').earned, 9);
	assert.equal(fall.row('program').target, 18);
	assert.equal(fall.total, spring.total);
});
