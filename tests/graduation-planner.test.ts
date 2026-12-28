import assert from 'node:assert/strict';
import test from 'node:test';
import type { CourseIndex, Offering } from '../src/lib/graduation/catalog.ts';
import type { Course } from '../src/lib/graduation/model.ts';
import { categorizer, listCourses, nearestTerm } from '../src/lib/graduation/planner.ts';
import { defaultProfile, simulate } from '../src/lib/graduation/simulator.ts';

const profile = { ...defaultProfile, year: 2023, term: 1 as const, major: 'CS' as const };
const offering = (code: string, title: string, type: string, semesters: string[], extra: Partial<Offering> = {}): Offering =>
	({ code, title, type, credit: 3, au: 0, semester: semesters[0], semesters, ...extra }) as Offering;

const index = {
	offerings: [
		offering('CS.20004', '이산구조', '전공필수', ['2025_1', '2024_1']),
		offering('CS.30000', '알고리즘 개론', '전공필수', ['2025_1']),
		offering('CS.40700', '인공지능개론', '전공선택', ['2025_1']),
		offering('CS.30600', '데이타베이스 개론', '전공선택', ['2023_3', '2025_3']),
		offering('EE.20001', '회로이론', '전공필수', ['2025_1']),
		offering('CS.49900', '전산학특강', '전공선택', ['2025_1'], { subtitle: '그래프 알고리즘' }),
		offering('CS.49900', '전산학특강', '전공선택', ['2024_3'], { subtitle: '양자 계산' })
	]
} as unknown as CourseIndex;

const list = (options: Partial<Parameters<typeof listCourses>[0]> = {}) => {
	const groups = listCourses({
		index, major: profile.major, categorize: categorizer(profile), term: '2025_1',
		rows: simulate(profile, [], (ko) => ko).rows, taken: () => false, ...options
	});
	return Object.fromEntries(groups.map(({ kind, items }) => [kind, items.map(({ course }) => course.code)]));
};

test('categorizer says which requirement a course counts towards', () => {
	const categorize = categorizer(profile);
	const course = (code: string, type: string) => ({ code, title: code, type, credit: 3, au: 0, semester: '2025_1' }) as Course;
	assert.equal(categorize(course('CS.20004', '전공필수')), 'required');
	assert.equal(categorize(course('CS.40700', '전공선택')), 'elective');
	assert.equal(categorize(course('MGT.50000', '석박사통합')), 'other');
});

test('nearestTerm prefers the later of two equally close terms', () => {
	assert.equal(nearestTerm(['2023_3', '2025_3'], '2025_1'), '2025_3');
	assert.equal(nearestTerm(['2024_1', '2026_1'], '2025_1'), '2026_1');
	assert.equal(nearestTerm(['2021_1'], '2025_1'), '2021_1');
	assert.equal(nearestTerm([], '2025_1'), '');
});

test('a term lists missing required courses before the rest', () => {
	const groups = list();
	assert.deepEqual(groups.missing, ['CS.20004', 'CS.30000']);
	assert.deepEqual([...groups.open].sort(), ['CS.40700', 'CS.49900', 'EE.20001']);
	assert.equal(groups.elsewhere, undefined);
});

test('courses taken in another term are not missing and go last', () => {
	const groups = list({ taken: (course) => course.code === 'CS.20004' });
	assert.deepEqual(groups.missing, ['CS.30000']);
	assert.equal(groups.open.at(-1), 'CS.20004');
});

test('a filter keeps only the courses of its requirement', () => {
	assert.deepEqual(list({ filter: 'required' }), { missing: ['CS.20004', 'CS.30000'] });
	assert.ok(!list({ filter: 'elective' }).open.includes('CS.20004'));
});

test('a search finds this term first, then other terms at their nearest offering', () => {
	assert.deepEqual(list({ query: '인공지능' }), { found: ['CS.40700'] });
	assert.deepEqual(list({ query: '데이타' }), { elsewhere: ['CS.30600'] });
	const [group] = listCourses({
		index, major: 'CS', categorize: categorizer(profile), term: '2025_1', rows: [], taken: () => false, query: '데이타'
	});
	assert.equal(group.items[0].course.semester, '2025_3');
});

test('a chosen condition lists its alternatives wherever they are offered', () => {
	const need = { label: '택1', options: ['CS.30000', 'CS.30600'] };
	assert.deepEqual(list({ filter: 'required', need }), { found: ['CS.30000'], elsewhere: ['CS.30600'] });
});

test('nothing is listed before the catalogue has loaded', () => {
	assert.deepEqual(list({ index: undefined, query: '이산' }), {});
});
