import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateCommon } from '../src/lib/graduation/common.ts';
import { common, type Course, type Profile } from '../src/lib/graduation/model.ts';

const base: Profile = {
	year: 2025, term: 1, major: 'CS', path: 'advanced', secondary: 'EE',
	international: false, talent: false
};

function course(code: string, type = '기초선택', credit = 3, semester = '2025_3'): Course {
	return { code, type, credit, semester, au: 0, title: code };
}
function activity(code: string, au = 1) {
	return { ...course(code, '교양필수', 0), au };
}
function evaluate(profile: Partial<Profile> = {}, courses: Course[] = []) {
	const result = evaluateCommon({ ...base, ...profile }, courses, (ko) => ko);
	const [general, activities, hss, basic, elective] = result.rows;
	const used = result.rows.flatMap((row) => row.used);
	assert.equal(new Set(used).size, used.length);
	assert.ok(used.every((c) => courses.includes(c)));
	return { ...result, general, activities, hss, basic, elective };
}

test('admission years select the appropriate total, mandatory credits, and AU', () => {
	const sports = [activity('HSS.10038', 2), activity('HSS.10039', 2)];
	for (const [year, total, general, au] of [
		[2013, 130, 6, 9], [2014, 130, 7, 9], [2016, 136, 7, 9], [2018, 136, 7, 8],
		[2022, 136, 7, 8], [2023, 138, 7, 4]
	]) {
		const result = evaluate({ year }, sports);
		assert.deepEqual([result.totalTarget, result.general.target, result.activities.target], [total, general, au]);
		assert.equal(result.activities.earned, year < 2023 ? 4 : 0);
	}
});

test('PE conversion changes graduation targets without editing transcript credits', () => {
	for (const au of [0, 1, 2, 3, 4]) {
		const sports = activity('HSS.10038', au);
		const result = evaluate({ year: 2022 }, [sports]);
		assert.equal(result.totalTarget, au === 0 || au === 2 ? 138 : 136);
		assert.equal(result.convertedCredits, au === 2 ? 2 : 0);
		assert.equal(result.activities.target, au === 0 || au === 2 ? 4 : 8);
		assert.equal(Boolean(result.activities.review?.length), au % 2 === 1);
		assert.equal(sports.credit, 0);
		assert.equal(evaluate({ year: 2023 }, [sports]).convertedCredits, 0);
	}
});

test('leadership needs two distinct courses and from 2025 one from each pair', () => {
	const samePair = ['HSS.10072', 'HSS.10073', 'HSS.10195', 'HSS.10099'].map((code) => activity(code));
	assert.equal(evaluate({ year: 2024 }, samePair).activities.earned, 4);
	const current = evaluate({}, samePair).activities;
	assert.equal(current.earned, 3);
	assert.deepEqual(current.needs[0].options, ['HSS.10074', 'HSS.10175']);
	assert.equal(evaluate({ year: 2024 }, [samePair[0], { ...samePair[0] }]).activities.earned, 1);
	assert.equal(evaluate({}, [...samePair, activity('HSS.10175')]).activities.earned, 4);
	assert.equal(evaluate({ year: 2017 }, [activity('HSS.10070')]).activities.earned, 1);
	assert.equal(evaluate({ year: 2018 }, [activity('HSS.10070')]).activities.earned, 0);
});

test('English and writing requirements change independently of the credit floor', () => {
	const english = [22, 23, 24, 25].map((n) => course('HSS.100' + n, '교양필수', 1));
	const current = evaluate({}, [...english, course('HSS.10001'), course('HSS.10002')]).general;
	assert.equal(current.earned, 7);
	assert.deepEqual(current.needs, []);
	assert.equal(evaluate({ year: 2013 }, [course('HSS.10010'), course('HSS.10011'), course('HSS.10004')]).general.needs.length, 0);
	const international = { international: true, year: 2019 };
	assert.ok(evaluate(international, english).general.review?.length);
	const korean = evaluate({ ...international, term: 3 }, [...english, course('HSS.10051'), course('HSS.10052')]).general;
	assert.deepEqual(korean.needs.map((n) => n.options), [['HSS.10152']]);
	assert.equal(korean.earned, 7);
});

test('HSS core and field checks use semester classifications and retroactive designations', () => {
	const courses = [course('HSS.30039', '인문사회선택(사회-융합)'), course('HSS.20051', '인문사회선택(문학예술-일반)')];
	const hss = evaluate({ year: 2022 }, courses).hss;
	assert.deepEqual(hss.needs, []);
	assert.equal(hss.earned, 6);
	assert.equal(hss.target, 21);
	assert.equal(evaluate({ year: 2021, path: 'double' }).hss.needs.length, 0);
	const double = evaluate({ year: 2022, path: 'double' }, [courses[1]]).hss;
	assert.equal(double.target, 12);
	assert.equal(double.needs.length, 1);
	assert.ok(double.needs[0].options?.includes('HSS.33801'));
	assert.equal(evaluate({ path: 'double' }, [course('HSS.33801', '인문사회선택', 3, '2026_3')]).hss.needs.length, 0);
	assert.ok(evaluate({ year: 2021 }, [course('HSS.29999', '인문사회선택')]).hss.review?.length);
	const language = [course('HSS.10075', '자유선택')];
	assert.equal(evaluate({ year: 2021, term: 1 }, language).hss.earned, 3);
	assert.equal(evaluate({ year: 2021, term: 3 }, language).hss.earned, 0);
});

test('basic requirements are per group with cohort-specific alternatives', () => {
	const courses = common.basic.onePerGroup.map((group) => course(group.anyOf[0], '기초필수', group.credits));
	assert.equal(evaluate({}, courses).basic.earned, 23);
	const alternate = [...courses.slice(0, -1), course('CS.10003', '기초필수'), course('CH.10001', '기초필수')];
	assert.equal(evaluate({}, alternate).basic.earned, 20);
	assert.equal(evaluate({ year: 2026 }, alternate).basic.needs.length, 0);
	const lab = [course('PH.10052', '기초필수', 1)];
	assert.equal(evaluate({ year: 2019, major: 'PH' }, lab).elective.earned, 1);
	assert.equal(evaluate({ year: 2020 }, lab).basic.earned, 1);
	const combined = [course('PH.10071', '기초필수', 4), course('PH.10041', '기초필수'), course('PH.10051', '기초필수', 1)];
	const result = evaluate({}, combined).basic;
	assert.equal(result.earned, 4);
	assert.equal(result.used.length, 1);
	assert.equal(result.needs.length, 7);
});

test('special admission and early industrial design have different basic requirements', () => {
	const result = evaluate({ talent: true });
	assert.equal(result.basic.target, 12);
	assert.equal(result.basic.needs.length, 0);
	assert.equal(result.elective.target, 20);
	assert.equal(evaluate({ year: 2010, major: 'ID' }).basic.target, 20);
	assert.equal(evaluate({ year: 2010, major: 'ID' }).basic.needs.length, 8);
	assert.equal(evaluate({ year: 2006 }).elective.target, null);
});

test('home department controls double major credits and designated electives', () => {
	assert.equal(evaluate({ path: 'double', major: 'CH' }).elective.target, 6);
	assert.equal(evaluate({ path: 'double', major: 'CS' }).elective.target, 3);
	assert.equal(evaluate({ path: 'double', major: 'MSB' }).elective.target, null);
	assert.deepEqual(evaluate({ major: 'BS', year: 2023 }).elective.needs[0].options, ['CH.10003']);
	assert.deepEqual(evaluate({ major: 'BS', year: 2024 }).elective.needs[0].options, ['BS.10022']);
	assert.deepEqual(evaluate({ major: 'ID' }).elective.needs[0].options, ['ID.20002']);
	assert.equal(evaluate({ major: 'MAS' }, [course('MAS.10010'), course('MAS.20001')]).elective.needs.length, 0);
	assert.equal(evaluate({ major: 'MAS', path: 'double' }, [course('MAS.10010')]).elective.needs.length, 1);
});

test('linear algebra courses both count only when both were completed before spring 2023', () => {
	const first = course('MAS.10009', '기초선택', 3, '2022_3');
	const other = course('MAS.10010', '기초선택', 3, '2022_4');
	assert.equal(evaluate({ year: 2022 }, [other, first]).elective.earned, 6);
	const result = evaluate({ year: 2022 }, [{ ...other, semester: '2023_1' }, first]).elective;
	assert.deepEqual(result.used, [first]);
	assert.equal(result.earned, 3);
	assert.equal(result.needs.length, 0);
});
