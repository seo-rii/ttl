import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import qrcode from 'qrcode';
import { qrUrl } from '../src/lib/core/pack.ts';
import { fromLecture, type Offering } from '../src/lib/graduation/catalog.ts';
import { departments, minorPrograms, type Course, type Department, type MinorProgram, type Profile } from '../src/lib/graduation/model.ts';
import { decodePlan, encodePlan, planUrl } from '../src/lib/graduation/share.ts';
import { defaultProfile, programKey, simulate } from '../src/lib/graduation/simulator.ts';
import type { Plan } from '../src/lib/graduation/storage.ts';
import type { Catalog } from '../src/lib/core/types.ts';

const terms = ['2021_1', '2021_3', '2022_1', '2022_3', '2023_1', '2023_3', '2024_1', '2024_3', '2025_1'];
const offerings: Offering[] = terms.flatMap((term) => {
	const { data }: Catalog = JSON.parse(readFileSync(new URL(`../static/ko/result_${term}.json`, import.meta.url), 'utf8'));
	const records = data.flatMap((lecture) => {
		const course = fromLecture(lecture, term);
		if (!course) return [];
		const { semester, ...record } = course;
		return [{ ...record, semesters: [semester] }];
	});
	// Like the planner's catalog, with one record for all sections that are the same.
	return [...new Map(records.map((record) => [JSON.stringify(record), record])).values()];
});

/** Courses as the planner saves them: undefined properties are gone. */
const saved = <T>(value: T): T => JSON.parse(JSON.stringify(value));
function pick(term: string, ...codes: string[]): Course[] {
	return codes.map((code) => {
		const { semesters, ...record } = offerings.find((offering) => offering.code === code && offering.semesters[0] === term)!;
		return { ...record, semester: term };
	});
}
const byHand = (code: string, title: string, type: string, credit: number, semester = '2025_3'): Course =>
	({ code, title, type, credit, au: 0, semester, subtitle: title.match(/<(.+)>/)?.[1] });

const double: Profile = { ...defaultProfile, year: 2021, path: 'double', secondary: 'EE' };
/** Four years: 45 courses of the catalog with four special topics, and three that are not in it. */
const large: Plan = {
	profile: double,
	courses: [
		...pick('2021_1', 'PH.10041', 'PH.10051', 'MAS.10001', 'CS.10001', 'HSS.10022', 'CH.10001', 'CH.10002', 'HSS.10195'),
		...pick('2021_3', 'PH.10042', 'MAS.10002', 'MAS.10009', 'BS.10020', 'CS.20006'),
		...pick('2022_1', 'CS.20004', 'CS.20300', 'MAS.20001', 'EE.20001', 'HSS.10023'),
		...pick('2022_3', 'CS.30000', 'CS.30101', 'EE.20002', 'EE.20004', 'HSS.10040'),
		...pick('2023_1', 'CS.30401', 'CS.30200', 'EE.20010', 'EE.20011', 'CS.30300'),
		...pick('2023_3', 'CS.30600', 'CS.30706', 'EE.30003', 'CS.40802', 'CS.49900'),
		...pick('2024_1', 'CS.40700', 'EE.30012', 'CS.40402', 'EE.30005', 'EE.49904'),
		...pick('2024_3', 'CS.40705', 'EE.30004', 'EE.40032', 'CS.49900'),
		...pick('2025_1', 'CS.30704', 'EE.30081', 'CS.49900'),
		byHand('EXCH101', '교환학생 인정: 분산 시스템의 이론과 실제', '전공선택', 3),
		byHand('EXCH102', '교환학생 인정: 유럽 현대미술사', '인문사회선택(문학예술-일반)', 2),
		byHand('INT.49500', '현장실습 및 인턴십', '인턴십', 3, '2025_2')
	]
};

/** By term and code: links keep no order within a term. */
const inOrder = (courses: Course[] = []) => saved(courses).sort((a, b) => a.semester.localeCompare(b.semester) || a.code.localeCompare(b.code));
const roundTrip = async (plan: Plan, records = offerings) => decodePlan('#' + await encodePlan(plan, records), records);

/** A hash with any content, for links the site did not make. */
async function forge(content: unknown) {
	const stream = new Blob([typeof content === 'string' ? content : JSON.stringify(content)]).stream().pipeThrough(new CompressionStream('deflate-raw'));
	const bits = [...new Uint8Array(await new Response(stream).arrayBuffer())].map((byte) => byte.toString(2).padStart(8, '0')).join('');
	return '1' + bits.replace(/.{1,5}/g, (five) => parseInt(five.padEnd(5, '0'), 2).toString(32));
}
const about = [2023, 1, 'CS', 'undecided', '', '', 0, 0];

test('a shared plan comes back with the same courses and the same result', async () => {
	const plan = await roundTrip(large);
	assert.ok(plan);
	assert.deepEqual(plan.missing, []);
	assert.deepEqual(plan.profile, large.profile);
	assert.deepEqual(inOrder(plan.courses), inOrder(large.courses));
	const report = (courses: Course[]) => saved(simulate(double, courses, (ko) => ko));
	assert.deepEqual(report(plan.courses), report(large.courses));
});

test('a full plan fits a QR code that a phone can read', async () => {
	const url = await planUrl(large, offerings);
	assert.match(url, /^https:\/\/ttl\.seorii\.page\/kaist\/plan#[\dA-Za-z]+$/);
	assert.match(qrUrl(url), /^https:\/\/ttl\.seorii\.page\/kaist\/plan#-[\dA-Z]+$/);
	assert.deepEqual(await decodePlan(new URL(qrUrl(url)).hash, offerings), await decodePlan(new URL(url).hash, offerings));
	const { version } = qrcode.create(qrUrl(url), { errorCorrectionLevel: 'L' });
	assert.ok(version <= 12, `version ${version}, ${url.length} characters`);
});

test('courses of the catalog take about two characters each', async () => {
	const courses = large.courses.slice(0, -3);
	const hash = await encodePlan({ profile: double, courses }, offerings);
	assert.ok(hash.length <= 90, `${hash.length} characters for ${courses.length} courses`);
});

test('links of every version open as before', async () => {
	const profile: Profile = { ...double, secondaryYear: 2023, secondaryTerm: 3 };
	const courses = [...pick('2024_3', 'CS.30000', 'EE.20004'), ...pick('2025_1', 'CS.49900', 'HSS.10022'), byHand('X1', '이름 <부제>', '전공선택', 3)];
	courses[1].preferredProgram = programKey(profile);
	for (const hash of [
		'16M53M2M280A4BDP2MUA1FE7JCOM24OGJ0RMAE4C644GDK2E1O9509G9COD02KDV0CT8IDRI1K9C9SJSC98QM4125G1G5RRANRC6G9NI3K1A5MMG8GL4GS0TQQ9H8K8IOIBQ5SIDQU7NPP576JDE9T4SPRCMK4C54DARAIS4K32OJ9VUH8B83FTVEBA7MDNFJQIRPFUB0RBT7AUVKENTJSDOG5CA4162IV800',
		'2HE75D2HGAJ952CHI60P8QDQMQ98NKCRNPFLMAB8A6QNREDDSB4OCE3H4MAGEBLF6LLNLK5LSDMFAN933LHHQ18T4KHHH06OB00-6BSAK0IIG547OURTQBHRWO050WE26J7KQBYW3LT0NVSXGF9',
		'3b5Jr6AcJaYItaTmGRkEcG1AmeF7Y3fTmqpJOcZouYBOZ5KgLJEO3vDiPUXBtv7MTpYBl2Jth2JQUKL8mVd8pE3DY9c09wRY1DCvh6ax'
	]) {
		const plan = await decodePlan('#' + hash, offerings);
		assert.deepEqual({ ...plan, courses: inOrder(plan?.courses) }, saved({ profile, courses: inOrder(courses), missing: [] }), hash.slice(0, 10));
	}
});

test('departments that no table has yet can be shared', async () => {
	const courses = ['2025_1 QED.10001', '2025_1 ABC.20002', '2025_1 CS.20004', '2025_3 ABC.20003', '2025_3 AAA.10000', '2025_3 QED.00000', '2030_1 NewDept.99999', '2030_1 QED.99999']
		.map((course) => course.split(' ')).map(([semester, code]) => ({ code, title: code, type: '전공선택', credit: 3, au: 0, semester }));
	const catalog = courses.map(({ semester, ...record }) => ({ ...record, semesters: [semester] }));
	const hash = await encodePlan({ profile: defaultProfile, courses }, catalog);
	assert.deepEqual(inOrder((await decodePlan(hash, catalog))?.courses), inOrder(courses));
	assert.deepEqual((await decodePlan(hash, []))?.missing.toSorted(), courses.map(({ code }) => code).sort());
});

test('courses are shared by code only when the catalog brings back the same record', async () => {
	const [course] = pick('2025_1', 'CS.20004');
	const changed = [{ ...course, credit: 4 }, { ...course, title: '이산구조 (인정)' }, { ...course, semester: '2020_4' }, { ...course, type: '자유선택', old: null }];
	for (const own of changed) assert.deepEqual((await roundTrip({ profile: defaultProfile, courses: [own] }))?.courses.map(({ title, type, credit, semester }) =>
		({ title, type, credit, semester })), [{ title: own.title, type: own.type, credit: own.credit, semester: own.semester }]);
	// Without a catalog every course carries its own data, so sharing works before it has loaded.
	assert.deepEqual(inOrder((await roundTrip(large, []))?.courses), inOrder(large.courses));
});

test('special topics with one code in one term stay apart', async () => {
	const topics = offerings.filter(({ code, semesters }) => code === 'CS.49900' && semesters[0] === '2025_1');
	assert.ok(new Set(topics.map(({ title }) => title)).size > 1);
	const courses = topics.map(({ semesters, ...topic }) => ({ ...topic, semester: '2025_1' }));
	assert.deepEqual(saved((await roundTrip({ profile: defaultProfile, courses }))?.courses), saved(courses));
});

test('only what the plan needs is in the link', async () => {
	const profile: Profile = { ...defaultProfile, secondary: 'MAS', path: 'advanced', secondaryYear: 2024, secondaryTerm: 1 };
	const course = { ...pick('2025_1', 'CS.20004')[0], preferredProgram: 'CS/double/MAS', note: 'private' };
	const plan = await roundTrip({ profile, courses: [course] });
	assert.deepEqual(plan?.profile, { ...defaultProfile, path: 'advanced' }, 'choices of another kind of program are left out');
	assert.equal(plan.courses[0].preferredProgram, undefined, 'as is a preference for a program that was given up');
	assert.ok(!('note' in plan.courses[0]));
});

test('programs, curricula, flags and preferences are kept', async () => {
	const profiles: Profile[] = [
		{ ...double, secondaryYear: 2023, secondaryTerm: 3, international: true },
		{ ...defaultProfile, path: 'minor', minorProgram: 'DHS', talent: true },
		{ ...defaultProfile, major: 'EE', secondary: 'CS', path: 'ai' }
	];
	for (const profile of profiles) {
		const courses = [pick('2025_1', 'CS.30704')[0], byHand('X1', '이름 <부제>', '전공선택', 1.5)]
			.map((course) => ({ ...course, preferredProgram: programKey(profile) }));
		const plan = await roundTrip({ profile, courses });
		assert.deepEqual(plan?.profile, profile);
		assert.deepEqual(saved(plan.courses), saved(courses));
	}
	for (const major of Object.keys(departments) as Department[]) {
		const secondary = major === 'CS' ? 'EE' : 'CS';
		const profile: Profile = { ...defaultProfile, major, secondary, path: 'double' };
		assert.deepEqual((await roundTrip({ profile, courses: [] }))?.profile, profile);
	}
	for (const minorProgram of Object.keys(minorPrograms) as MinorProgram[]) {
		const profile: Profile = { ...defaultProfile, path: 'minor', minorProgram };
		assert.deepEqual((await roundTrip({ profile, courses: [] }))?.profile, profile);
	}
	assert.deepEqual(await roundTrip({ profile: defaultProfile, courses: [] }), { profile: defaultProfile, courses: [], missing: [] });
});

test('a course the catalog lost is named, not invented', async () => {
	const plan = await decodePlan(await encodePlan({ profile: defaultProfile, courses: pick('2025_1', 'CS.20004', 'CS.30000') }, offerings),
		offerings.filter(({ code }) => code !== 'CS.30000'));
	assert.deepEqual(plan?.courses.map(({ code }) => code), ['CS.20004']);
	assert.deepEqual(plan.missing, ['CS.30000']);
});

test('damaged links open nothing', async () => {
	const hash = await encodePlan(large, offerings);
	const timetable = btoa(JSON.stringify([{ code: 'CS.20004', group: 'A', dept: 4421 }]));
	const second = '2HE75D2HGAJ952CHI60P8QDQMQ98NKCRNPFLMAB8A6QNREDDSB4OCE3H4MAGEBLF6LLNLK5LSDMFAN933LHHQ18T4KHHH06OB00-6BSAK0IIG547OURTQBHRWO050WE26J7KQBYW3LT0NVSXGF9';
	const packed = '2' + second.split('-')[1];
	const cuts = (text: string) => Array.from({ length: text.length - 1 }, (_, end) => text.slice(0, end + 1));
	for (const broken of [
		'', '#', '1', '#1', '2', '#2', '2-', timetable, '#263-CS20004A', '1' + second.slice(1), '3' + second.slice(1), '1!' + second, '2-' + second.slice(1), second + '-', second + '0',
		'0', '3', '01', '-', '-1', '-' + hash, '1' + hash, '2' + hash, hash + '-', hash + '0', hash + '!', hash.toLowerCase(), hash.slice(1),
		...cuts(second), ...cuts(packed), ...cuts(hash), ...cuts(new URL(qrUrl('https://ttl.seorii.page/plan#' + hash)).hash),
		...['1', '2', '3', '-'].flatMap((start) => [start + 'A'.repeat(39_000), start + 'A'.repeat(50_000)])
	]) assert.equal(await decodePlan(broken, offerings), null, broken.slice(0, 30));
	assert.ok(await decodePlan(packed, offerings), 'without the courses entered by hand');
	assert.ok(await decodePlan(second.toLowerCase(), offerings), 'capitals were only for the QR code');
});

test('forged links open nothing', async () => {
	const course = ['X1', '2025_1', '이름', '전공선택', 3, 0, '', 0];
	const replaced = (at: number, value: unknown) => [about, {}, [course.with(at, value as string)]];
	assert.ok(await decodePlan(await forge([about, { '2025_1': 'CS20004' }, [course]]), offerings));
	for (const content of [
		'', 'null', '{}', '[]', '[[],{},[]]', [about], [about, null, []], [about, {}, null], [about, {}, [null]],
		[about.with(0, 1990), {}, []], [about.with(2, 'XX'), {}, []], [about.with(2, 'constructor'), {}, []], [about.with(3, '__proto__'), {}, []],
		[about.with(3, 'double').with(4, 'toString'), {}, []], [about.with(3, 'double').with(5, '1990_1'), {}, []],
		[about, { '2025_1': 'CS20004<b>' }, []], [about, { '2025_1': 5 }, []], [about, { '2025_1': ['CS20004'] }, []],
		replaced(0, ''), replaced(0, {}), replaced(1, '0001_1'), replaced(1, '2025_5'), replaced(2, 7), replaced(2, null), replaced(3, []),
		replaced(4, -1), replaced(4, 1e9), replaced(4, '3'), replaced(4, null), replaced(5, 1e9), replaced(6, 5),
		[about, {}, Array.from({ length: 501 }, (_, i) => course.with(0, 'X' + i))],
		// A few hundred bytes that would unpack to far more than any plan.
		'[' + ' '.repeat(5_000_000) + ']'
	]) assert.equal(await decodePlan(await forge(content), offerings), null, JSON.stringify(content).slice(0, 80));
});

test('repeated courses in a link are opened once', async () => {
	const own = ['X1', '2025_1', '이름', '전공선택', 3, 0, '', 0];
	const plan = await decodePlan(await forge([about, { '2025_1': 'CS20004CS20004' }, [own, own, own.with(1, '2025_3')]]), offerings);
	assert.deepEqual(plan?.courses.map(({ code }) => code), ['CS.20004', 'X1']);
});
