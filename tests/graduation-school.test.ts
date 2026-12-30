import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import type { Catalog } from '../src/lib/core/types.ts';
import { CHECKED } from '../src/lib/graduation/index.ts';
import { creditsOf } from '../src/lib/graduation/school/slot.ts';
import type { Course } from '../src/lib/graduation/model.ts';
import { SchoolRules, UNLISTED, type SchoolProfile, type SchoolReport } from '../src/lib/graduation/school/evaluate.ts';
import type { Graduation } from '../src/lib/graduation/school/format.ts';
import { schoolProgress } from '../src/lib/graduation/school/progress.ts';
import { parsePlan, pathsOf, secondsOf, tidyProfile, toCourse } from '../src/lib/graduation/school/storage.ts';
import { SCHOOLS } from '../src/schools/index.ts';

const ko = (text: string) => text;
const ids: string[] = SCHOOLS.filter((id) => existsSync(`src/schools/${id}/graduation.json`));
const files = new Map<string, Graduation>(ids.map((id) => [id, JSON.parse(readFileSync(`src/schools/${id}/graduation.json`, 'utf8'))]));

/** Every course of a university, the latest one of each code first. */
const offered = new Map(ids.map((id) => [id, readdirSync(`static/${id}/ko`).filter((file) => /^result_\d{4}_\d\.json$/.test(file)).sort().reverse().flatMap((file) => {
	const { data, deptMap }: Catalog = JSON.parse(readFileSync(`static/${id}/ko/${file}`, 'utf8'));
	return data.flatMap((lecture) => toCourse(lecture, deptMap, '2024_1') ?? []);
})]));

const pick = (id: string, ...codes: string[]) => codes.map((code): Course => {
	const course = offered.get(id)!.find((course) => course.code === code);
	assert.ok(course, `${id} ${code}`);
	return course;
});

const byHand = (title: string, type: string, credit: number, place?: string): Course => ({ code: '', title, type, credit, au: 0, semester: '2024_1', place });

const count = (id: string, profile: SchoolProfile, courses: Course[] = [], ticks: string[] = []) =>
	new SchoolRules(files.get(id)!, profile, ko).evaluate({ courses, ticks });

const row = (report: SchoolReport, id: string) => {
	const found = report.rows.find((row) => row.id === id);
	assert.ok(found, id);
	return found;
};
const amounts = (report: SchoolReport, ...ids: string[]) => ids.map((id) => [row(report, id).earned, row(report, id).target]);

test('POSTECH counts only one of the statistics alternatives towards STC', () => {
	const profile = { year: 2026, department: 'csed', path: 'single', second: '' };
	const courses = pick('postech', 'MATH230', 'IMEN272', 'MATH200', 'MATH203', 'MATH210');
	for (const order of [courses, courses.toReversed()]) {
		const report = count('postech', profile, order);
		assert.deepEqual(amounts(report, 'stc'), [[12, 15]]);
		assert.equal(row(report, 'stc').used.length, 4);
	}
});

test('SNU, computer science 2024: 63 credits of the major with 8 courses by name, and 53 of general education', () => {
	const profile: SchoolProfile = { year: 2024, department: 'cse', path: 'single', second: '' };
	const report = count('snu', profile, pick('snu', '4190.101', 'M1522.000600', 'M1522.000900', '4190.308', 'M1522.000800', 'M1522.002400', 'M1522.001800', 'F11.101', 'F31.101', 'F33.106'));
	// 이산수학 3, 컴퓨터프로그래밍 4 by the catalog, 자료구조 4, 컴퓨터구조 3, 시스템프로그래밍 4 of the 30 required.
	const required = creditsOf(pick('snu', '4190.101', 'M1522.000600', 'M1522.000900', '4190.308', 'M1522.000800'));
	assert.deepEqual(amounts(report, 'major.required', 'major.elective', 'ge-total'), [[required, 30], [creditsOf(pick('snu', 'M1522.002400', 'M1522.001800')), 33], [6, 53]]);
	// 대학 글쓰기 1, 기초수학 1 and 물리학 1 have 2, 1 and 3 credits. They are in an area by their codes, and in the total as well.
	assert.deepEqual(amounts(report, 'writing', 'quant', 'science'), [[2, 4], [1, 16], [3, 12]]);
	assert.equal(report.totalTarget, 130);
	assert.deepEqual(row(report, 'major.required').needs.map(({ label }) => label), ['논리설계', '전기전자회로', '알고리즘', '공과대학 공통교과목 3학점']);
	// A minor takes 48 of the own major and 21 there.
	const minor = count('snu', { ...profile, path: 'minor', second: 'stat' });
	assert.equal(row(minor, 'major.required').target! + row(minor, 'major.elective').target!, 48);
	assert.equal(row(minor, 'second').target, 21);
});

test('SNU, one sum for several areas takes the courses of all of them', () => {
	const mathematics = pick('snu', 'F31.104'), physics = pick('snu', 'F33.106');
	for (const [year, department, id, target] of [[2022, 'physics', 'quant', 24], [2024, 'physics', 'quant', 24], [2026, 'tif', 'math', 20]] as const) {
		const report = count('snu', { year, department, path: 'single', second: '' }, [...mathematics, ...physics]);
		assert.deepEqual(amounts(report, id), [[creditsOf([...mathematics, ...physics]), target]], `${year} ${department}`);
	}
});

test('SNU, statistics counts as science where the table of a department names it there', () => {
	const mathematics = pick('snu', 'F31.104', 'F31.104L', 'F31.105', 'F31.105L', 'F31.201', 'F31.202');
	const science = pick('snu', 'F33.106', 'F33.106L', 'F33.107', 'F33.107L', 'F32.102', 'F32.102L');
	const report = count('snu', { year: 2024, department: 'x-eng-ae-20', path: 'single', second: '' }, [...science, ...mathematics]);
	assert.deepEqual(amounts(report, 'quant', 'science'), [[12, 12], [12, 12]]);
});

test('Korea, Korean literature 2023 with computer science: 42 credits of each, and no course counts for both', () => {
	const report = count('korea', { year: 2023, department: 'korean', path: 'double', second: 'computer' },
		pick('korea', 'COSE101', 'COSE213', 'COSE214', 'COSE211', 'COSE242', 'KORE230', 'KORE212', 'KORE306', 'KORE151'));
	assert.deepEqual(amounts(report, 'major.required', 'major.elective', 'second', 'foundation'), [[3, 6], [6, 36], [12, 42], [0, 4]]);
	assert.equal(row(report, 'second').needs.length, 4);
	// 학문의기초 of the other department and a general course of no known area count for the total only.
	assert.deepEqual(report.unassigned.map(({ code }) => code).sort(), ['COSE101', 'KORE151']);
	assert.deepEqual([report.total, report.totalTarget, report.remaining], [27, 130, 103]);
});

test('Inha, computer engineering 2022: 65 credits of the major, of which 18 are 6 courses by name', () => {
	const profile: SchoolProfile = { year: 2022, department: 'computer', path: 'single', second: '' };
	const report = count('inha', profile, pick('inha', 'CSE1103', 'CSE1312', 'CSE4205', 'CSE2104'));
	// 이산구조 is a required course by its category, but not one of the six.
	assert.deepEqual(amounts(report, 'major.required', 'major.elective'), [[6, 18], [6, 47]]);
	assert.deepEqual(row(report, 'major.required').needs.map(({ label }) => label), ['객체지향프로그래밍 1', '컴퓨터공학입문', '논리회로', '자료구조']);
	assert.equal(report.totalTarget, 130);
	assert.deepEqual(row(report, 'major.required').used.map(({ code }) => code).sort(), ['CSE1103', 'CSE4205']);
});

test('GIST, physics 2023: 36 credits of the major, and the limit of 42 is for the student to check', () => {
	const profile: SchoolProfile = { year: 2023, department: 'ps', path: 'major', second: '' };
	const report = count('gist', profile, pick('gist', 'PS2103', 'PS3104', 'PS4209'));
	assert.equal(report.totalTarget, 130);
	const major = report.rows.filter(({ kind }) => ['major', 'required', 'elective'].includes(kind));
	assert.equal(major.reduce((sum, { target }) => sum + target!, 0), 36);
	assert.equal(creditsOf(major.flatMap(({ used }) => used)), 9);
	assert.ok(major.some(({ review }) => review.some((text) => text.includes('42학점'))));
});

test('Sogang has no categories: the department says what is of the major', () => {
	const report = count('sogang', { year: 2023, department: 'history', path: 'single', second: '' }, pick('sogang', 'HIS2006', 'HIS4005', 'COR1012'));
	const major = report.rows.filter(({ kind }) => ['major', 'required', 'elective'].includes(kind));
	assert.equal(major.reduce((sum, { target }) => sum + target!, 0), 48);
	assert.equal(creditsOf(major.flatMap(({ used }) => used)), 6);
	assert.ok(report.rows.some(({ kind, used }) => kind === 'general' && used.some(({ code }) => code === 'COR1012')));
});

test('what is not known has no amount, and the rest is counted', () => {
	const business = count('korea', { year: 2024, department: 'business', path: 'advanced', second: '' });
	const major = row(business, 'major');
	assert.deepEqual([major.target, major.unknown], [null, true]);
	assert.equal(business.totalTarget, 130);
	assert.ok(business.review.length);
	const history = count('sogang', { year: 2026, department: 'history', path: 'single', second: '' });
	assert.equal(history.totalTarget, null);
	assert.equal(schoolProgress(history, ko).complete, false);
});

/** All that a profile asks for, put in by hand, and every point ticked off. */
function everything(id: string, profile: SchoolProfile) {
	const rules = new SchoolRules(files.get(id)!, profile, ko);
	const report = rules.evaluate({ courses: [], ticks: [] });
	const items = report.rows.flatMap(({ needs }) => needs);
	const courses = items.map(({ title, label }, i) => byHand(title ?? `${label} ${i}`, '', 3));
	for (const { id } of rules.places) courses.push(...Array.from({ length: 70 }, (_, i) => byHand(`${id} ${i}`, '', 3, id)));
	return { rules, courses, ticks: [...rules.promises.keys()] };
}

test('nothing is complete while a point is open, and never without all the data', () => {
	let complete = 0;
	const stuck: string[] = [];
	for (const [id, graduation] of files) {
		for (const [department, { cohorts, secondOnly }] of Object.entries(graduation.departments)) {
			if (secondOnly) continue;
			for (const { from } of cohorts) {
				const year = Math.max(from, graduation.years[0]);
				for (const path of pathsOf(graduation, { department, year })) {
					const second = secondsOf(graduation, { path, department })[0] ?? '';
					const profile = { year, department, path, second };
					const { rules, courses, ticks } = everything(id, profile);
					const at = `${id} ${JSON.stringify(profile)}`;
					const report = rules.evaluate({ courses, ticks });
					const done = schoolProgress(report, ko).complete;
					if (report.totalTarget === null || report.partial || report.rows.some(({ target }) => target === null)) assert.equal(done, false, at);
					if (done) complete++;
					// All that is known can be done, except for what looks for certain courses among the others.
					else if (report.totalTarget !== null && !report.partial && !report.missingProgram && report.rows.every(({ target, within }) => target !== null && !within)) stuck.push(at);
					const asked = report.conditions.filter(({ none }) => !none);
					for (const tick of [asked[0]?.id, report.rows.find(({ review }) => review.length)?.id].filter((tick) => tick !== undefined)) {
						const open = schoolProgress(rules.evaluate({ courses, ticks: ticks.filter((other) => other !== tick && other !== CHECKED + tick) }), ko);
						assert.equal(open.complete, false, `${at} without ${tick}`);
					}
					assert.equal(schoolProgress(rules.evaluate({ courses, ticks: [] }), ko).complete, false, `${at} without ticks`);
					if (second) assert.equal(schoolProgress(new SchoolRules(graduation, { ...profile, second: '' }, ko).evaluate({ courses, ticks }), ko).complete, false, `${at} without a second`);
				}
			}
		}
	}
	assert.deepEqual(stuck, []);
	assert.ok(complete > 1500, `only ${complete} can be completed at all`);
});

test('a course counts once, where it was put or where it is needed', () => {
	const profile: SchoolProfile = { year: 2024, department: 'cse', path: 'single', second: '' };
	const [course] = pick('snu', 'M1522.001800');
	const twice = count('snu', profile, [course, { ...course, semester: '2025_1' }]);
	assert.equal(twice.total, 3);
	const general = twice.rows.find(({ kind }) => kind === 'general')!;
	const moved = count('snu', profile, [{ ...course, place: general.id }]);
	assert.deepEqual([row(moved, general.id).earned, row(moved, 'major.elective').earned, moved.total], [3, 0, 3]);
	// A place of another path is no place, and the course counts where it does by itself.
	assert.equal(row(count('snu', profile, [{ ...course, place: 'second' }]), 'major.elective').earned, 3);
});

test('courses put somewhere by hand can stand for those that are named there, once the student says so', () => {
	const profile: SchoolProfile = { year: 2023, department: 'korean', path: 'advanced', second: '' };
	// 공통교양 asks for several groups. Courses of 2023 are in no catalog, so nobody knows which these are.
	const courses = Array.from({ length: 5 }, (_, i) => byHand(`교양 ${i}`, '', 3, 'ge-required'));
	const open = row(count('korea', profile, courses), 'ge-required');
	assert.deepEqual([open.earned, open.target], [15, 13]);
	assert.ok(open.needs.length && open.review.some((text) => text.includes(open.needs[0].label)));
	assert.deepEqual(row(count('korea', profile, courses, [CHECKED + 'ge-required']), 'ge-required').needs, []);
	// The tick alone does not make up for credits.
	assert.ok(row(count('korea', profile, courses.slice(1, 3), [CHECKED + 'ge-required']), 'ge-required').needs.length);
	assert.ok(row(count('korea', profile, [], [CHECKED + 'ge-required']), 'ge-required').needs.length);
});

test('in whatever order the courses were taken, they count for the same', () => {
	const courses = pick('inha', 'CSE1103', 'CSE1312', 'CSE4205', 'CSE2104', 'MTH1902', 'CSE3212');
	const rows = (courses: Course[]) => count('inha', { year: 2022, department: 'computer', path: 'single', second: '' }, courses).rows.map(({ id, earned }) => [id, earned]);
	assert.deepEqual(rows(courses), rows([...courses].reverse()));
});

test('Dongguk, information and communication engineering 2023: 60 credits with seven courses by name, 30 of MSC and 14 of general education', () => {
	const profile: SchoolProfile = { year: 2023, department: 'information-communication-abeek', path: 'single', second: '' };
	const report = count('dongguk', profile, pick('dongguk', 'INC2033', 'INC2028', 'INC4085', 'INC2029', 'INC4104', 'PRI4001', 'PRI4012', 'PRI4002', 'PRI4013', 'PRI4035', 'PRI4041', 'RGC0005', 'RGC0018'));
	// Required 3 × 3, elective 2 × 3. MSC: calculus 3 + 3, physics with its laboratory 4 + 4, programming 3. General: 3 + 1. Economics of engineering 3.
	assert.deepEqual(amounts(report, 'major.required', 'major.elective', 'msc', 'engineering-literacy', 'ge-total', 'ge-writing'), [[9, 21], [6, 39], [17, 30], [3, 6], [4, 14], [3, 3]]);
	assert.deepEqual(row(report, 'major.required').needs.map(({ label }) => label), ['자료구조와실습', '신호와시스템', '데이터통신', '통신이론']);
	assert.deepEqual(row(report, 'msc').needs.map(({ label }) => label), ['산업수학', '과학 1과목', '전산학 추가 1과목']);
	assert.deepEqual([report.total, report.totalTarget], [39, 130]);
	// Those admitted from 2024 need 24 of MSC and 25 of general education.
	assert.deepEqual(amounts(count('dongguk', { ...profile, year: 2024 }), 'msc', 'ge-total'), [[0, 24], [0, 25]]);
});

test('Dongguk, business 2025 with computer science: 48 and 36 credits, and what the other college asks of a double major', () => {
	const courses = pick('dongguk', 'DBA2002', 'DBA2006', 'CSC2004', 'CSC2007', 'CSC2001', 'CSC4012', 'PRI4001', 'EGC7026', 'RGC0005', 'RGC1083', 'RGC1010', 'RGC1093');
	const profile: SchoolProfile = { year: 2025, department: 'business', path: 'double', second: 'computer-ai' };
	const report = count('dongguk', profile, courses);
	// All of these have 3 credits.
	assert.deepEqual(amounts(report, 'major.required', 'major.elective', 'second', 'second.basics-msc', 'second.literacy', 'ge-total', 'ge-communication', 'ge-creative', 'ge-digital'),
		[[6, 24], [0, 24], [12, 36], [3, 21], [3, 6], [12, 28], [6, 6], [3, 9], [3, 6]]);
	assert.deepEqual(row(report, 'second').needs.map(({ label }) => label), ['알고리즘', '컴퓨터구성']);
	assert.deepEqual([report.total, report.totalTarget], [36, 130]);
	// Alone it takes 72. For a minor the own major stays as large, and 21 credits are needed there.
	const [alone, minor] = (['single', 'minor'] as const).map((path) => count('dongguk', { ...profile, path, second: path === 'minor' ? 'computer-ai' : '' }, courses));
	for (const report of [alone, minor]) assert.deepEqual(amounts(report, 'major.required', 'major.elective'), [[6, 24], [0, 48]]);
	assert.deepEqual(amounts(minor, 'second'), [[12, 21]]);
});

test('Inha offers only the paths of a department, and joint programmes only as the second one', () => {
	const inha = files.get('inha')!;
	const [medicine] = Object.entries(inha.departments).find(([, { name }]) => name.ko.startsWith('의예'))!;
	assert.deepEqual(pathsOf(inha, { department: medicine, year: 2024 }), ['single']);
	const joint = Object.keys(inha.departments).filter((id) => inha.departments[id].secondOnly);
	assert.equal(joint.length, 61);
	assert.deepEqual(secondsOf(inha, { path: 'linked', department: 'computer' }), joint);
	assert.ok(!secondsOf(inha, { path: 'double', department: 'computer' }).some((id) => joint.includes(id)));
	assert.equal(parsePlan(inha, JSON.stringify({ profile: { year: 2024, department: joint[0], path: 'single', second: '' }, courses: [] })), null);
});

test('Seoul, materials 2024: courses that were given another name count for the old ones', () => {
	const profile: SchoolProfile = { year: 2024, department: 'materials', path: 'single', second: '' };
	const report = count('uos', profile, pick('uos', '02115', '01966', '01545', '01546', '01951', '02116', '02117', '02121', '02122', '02125', '01407', '01033', '39144', '39044', '40121'));
	// 의사소통 4, 영어 4, 진로개발 1 of 2, 수학 6, 학문기초 12 and 공학소양 2 of 8. 한문 is in an area that engineers do not need.
	assert.deepEqual(amounts(report, 'communication', 'english', 'career', 'math', 'basic', 'engineering', 'ge-total'),
		[[4, 4], [4, 4], [1, 2], [6, 6], [12, 12], [2, 8], [32, 36]]);
	// 신소재공학개론Ⅱ was 신소재공학 until 2025. C프로그래밍 is of another department, which the list of electives accepts.
	assert.deepEqual(amounts(report, 'major.required', 'major.elective'), [[3, 12], [6, 60]]);
	assert.deepEqual(row(report, 'major.required').needs.map(({ label }) => label), ['창의공학기초설계', '신소재종합설계', '신소재공학개론(현 신소재공학개론Ⅰ) 1과목']);
	assert.deepEqual([report.total, report.totalTarget], [41, 130]);
});

test('Seoul, economics 2026 with statistics: 36 credits of the one and 42 of the other', () => {
	const report = count('uos', { year: 2026, department: 'economics', path: 'double', second: 'statistics' },
		pick('uos', '02115', '01966', '01545', '02111', '01404', '28003', '28004', '28012', '28015', '28020', '47002', '47740', '47011'));
	assert.deepEqual(amounts(report, 'major.required', 'major.elective', 'second'), [[12, 12], [3, 24], [9, 42]]);
	assert.deepEqual(row(report, 'second').needs.map(({ label }) => label), ['기초확률론', '회귀분석I']);
	assert.deepEqual(amounts(report, 'communication', 'english', 'career', 'ai', 'creative', 'nature', 'ge-total'),
		[[4, 4], [2, 4], [0, 2], [3, 6], [0, 3], [3, 3], [12, 35]]);
	// The majors across departments are only there as the second one, and architecture takes nobody for that.
	const uos = files.get('uos')!;
	assert.ok(secondsOf(uos, { path: 'fusion', department: 'economics' }).every((id) => uos.departments[id].secondOnly));
	assert.ok(!uos.departments.architecture.cohorts.some(({ asDouble, asMinor }) => asDouble || asMinor));
});

test('a profile keeps what the new choice still has', () => {
	const inha = files.get('inha')!;
	const [medicine] = Object.entries(inha.departments).find(([, { name }]) => name.ko.startsWith('의예'))!;
	const profile: SchoolProfile = { year: 2024, department: 'computer', path: 'minor', second: UNLISTED };
	assert.deepEqual(tidyProfile(inha, profile), profile);
	assert.deepEqual(tidyProfile(inha, { ...profile, department: medicine }), { year: 2024, department: medicine, path: 'single', second: '' });
});

test('a saved plan is read back, and a broken one is not', () => {
	const snu = files.get('snu')!;
	const plan = { profile: { year: 2024, department: 'cse', path: 'single', second: '' }, courses: pick('snu', '4190.101'), ticks: ['thesis'] };
	assert.deepEqual(parsePlan(snu, JSON.stringify(plan)), JSON.parse(JSON.stringify(plan)));
	for (const broken of ['', '{}', 'null', JSON.stringify({ ...plan, profile: { ...plan.profile, department: 'constructor' } }), JSON.stringify({ ...plan, profile: { ...plan.profile, year: 1999 } }),
		JSON.stringify({ ...plan, courses: [{ ...plan.courses[0], credit: 1e9 }] }), JSON.stringify({ ...plan, ticks: [1] })]) {
		assert.equal(parsePlan(snu, broken), null, broken.slice(0, 80));
	}
});

test('Pusan, Korean literature 2026: 30 + 39 credits of the major and the three parts of general education', () => {
	const profile: SchoolProfile = { year: 2026, department: 'korean-language-and-literature', path: 'single', second: '' };
	// Two basic and three required courses, two electives; College English, history, science, and a creative course.
	const report = count('pusan', profile, pick('pusan', 'KL1500547', 'KL1600207', 'KL2000016', 'KL2000033', 'KL2300093', 'KL2000017', 'KL2000018', 'ZE1000113', 'ZF1100265', 'ZF1100272', 'ZF1200746'));
	// 전공기초 12 and 전공필수 18; 전공선택 18 and 심화전공 21.
	assert.deepEqual(amounts(report, 'major.required', 'major.elective'), [[15, 30], [6, 39]]);
	assert.deepEqual(amounts(report, 'ge-core', 'ge-balance', 'ge-creative'), [[2, 9], [6, 15], [3, 6]]);
	assert.deepEqual(row(report, 'ge-balance').needs.map(({ label }) => label), ['3개 영역 더']);
	assert.deepEqual(row(report, 'ge-creative').needs.map(({ label }) => label), ['1개 영역 더']);
	assert.deepEqual(row(report, 'major.required').needs.map(({ label }) => label), ['국어국문학의기초', '문학의이해', '고전문학자료와해석', '문예비평', '국어사']);
	assert.deepEqual([report.total, report.totalTarget], [32, 126]);
});

test('Pusan, business 2025 with statistics: 60 credits here and 57 there instead of 81', () => {
	const profile: SchoolProfile = { year: 2025, department: 'business-administration', path: 'double', second: 'statistics' };
	const own = pick('pusan', 'DB1600358', 'DB1600351', 'DB3000927', 'DB3000929'), other = pick('pusan', 'ST1500364', 'ST2200405', 'ST2002214');
	const report = count('pusan', profile, [...own, ...other, ...pick('pusan', 'ZE1000113')]);
	assert.deepEqual(amounts(report, 'major.required', 'major.elective', 'second', 'ge-core', 'ge-balance'), [[9, 39], [3, 21], [9, 57], [2, 9], [0, 21]]);
	assert.equal(report.totalTarget, 126);
	const targets = (year: number) => amounts(count('pusan', { ...profile, year, path: 'single', second: '' }), 'major.required', 'major.elective').map(([, target]) => target);
	assert.deepEqual([targets(2025), targets(2026)], [[39, 42], [39, 39]]);
});

test('Pusan, a list with the required courses of the intensive major does not ask for all of them with a minor', () => {
	const profile: SchoolProfile = { year: 2024, department: 'mechanical-engineering', path: 'minor', second: 'economics' };
	const report = count('pusan', profile, pick('pusan', 'DM1500214', 'DM2300811'));
	assert.deepEqual(amounts(report, 'major', 'second'), [[6, 61], [0, 21]]);
	assert.deepEqual(row(report, 'major').needs, []);
	assert.ok(row(report, 'major').review.includes('필수과목 목록 73학점 중 61학점'));
	const single = count('pusan', { ...profile, path: 'single', second: '' });
	assert.deepEqual(amounts(single, 'major.required', 'major.elective'), [[0, 73], [0, 33]]);
	assert.ok(row(single, 'major.required').needs.some(({ label }) => label === '열역학'));
});

test('Konkuk, computer science 2023: no required courses, and new courses count for the old college-wide ones', () => {
	const profile: SchoolProfile = { year: 2023, department: 'computer', path: 'single', second: '' };
	// Three electives; C programming and linear algebra are of the new 기반교양, but have the titles of 지정교양; Eastern thought has not.
	const report = count('konkuk', profile, pick('konkuk', 'BBAB11792', 'BBAB12001', 'BBAB12022', 'BKSA57369', 'BKSA11967', 'BKSA04059', 'BKSA16970', 'BKSA51402', 'BKSA11081', 'BKSA10962', 'BKSA11071', 'BKSA10999'));
	assert.deepEqual(amounts(report, 'major', 'ge-designated', 'ge-basic', 'ge-advanced', 'ge-career'), [[9, 72], [6, 18], [8, 15], [6, 12], [0, 2]]);
	assert.deepEqual(row(report, 'ge-basic').needs.map(({ label }) => label), ['S/W 2과목', '인성 1과목']);
	assert.deepEqual(row(report, 'ge-advanced').needs.map(({ label }) => label), ['학문소양 및 인성함양 2과목', '글로벌 인재양성 1과목']);
	assert.deepEqual([report.total, report.totalTarget], [32, 132]);
});

test('Konkuk, business 2026 with computer science: 36 credits of each, where one major alone takes 72', () => {
	const profile: SchoolProfile = { year: 2026, department: 'business', path: 'double', second: 'computer' };
	const report = count('konkuk', profile, pick('konkuk', 'BNBA09271', 'BNBA06828', 'BNBA54873', 'BNBA11847', 'BBAB12001', 'BBAB12016', 'BKSA16970', 'BKSA11088', 'BKSA54991', 'BKSA11736'));
	// 전공기초 9 and 전공필수 22 of the 36, and 전공기초 15 and 전공필수 22 of the 72.
	assert.deepEqual(amounts(report, 'major.required', 'major.elective', 'second', 'ge-basic', 'ge-advanced', 'ge-foundation'), [[7, 31], [3, 5], [6, 36], [4, 13], [0, 12], [5, 13]]);
	assert.deepEqual(row(report, 'ge-foundation').needs.map(({ label }) => label), ['진로탐색 1과목', '전공탐색 6학점']);
	assert.deepEqual([report.total, report.totalTarget], [25, 124]);
	const single = count('konkuk', { ...profile, path: 'single', second: '' });
	assert.deepEqual(amounts(single, 'major.required', 'major.elective'), [[0, 37], [0, 35]]);
	assert.ok(row(single, 'major.required').needs.some(({ label }) => label === '마케팅'));
});
