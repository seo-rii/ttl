import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import type { Catalog } from '../src/lib/core/types.ts';
import type { Course } from '../src/lib/graduation/model.ts';
import type { Offering } from '../src/lib/graduation/index.ts';
import { SchoolRules, type SchoolProfile } from '../src/lib/graduation/school/evaluate.ts';
import type { Graduation } from '../src/lib/graduation/school/format.ts';
import { decodePlan, encodePlan } from '../src/lib/graduation/school/share.ts';
import { toCourse, type SchoolPlan } from '../src/lib/graduation/school/storage.ts';

const read = (id: string) => {
	const graduation: Graduation = JSON.parse(readFileSync(`src/schools/${id}/graduation.json`, 'utf8'));
	const offerings: Offering[] = readdirSync(`static/${id}/ko`).filter((file) => /^result_\d{4}_\d\.json$/.test(file)).flatMap((file) => {
		const { data, deptMap }: Catalog = JSON.parse(readFileSync(`static/${id}/ko/${file}`, 'utf8'));
		const records = data.flatMap((lecture) => {
			const course = toCourse(lecture, deptMap, file.slice(7, -5));
			if (!course) return [];
			const { semester, ...record } = course;
			return [{ ...record, semesters: [semester] }];
		});
		return [...new Map(records.map((record) => [JSON.stringify(record), record])).values()];
	});
	const key: Parameters<typeof decodePlan>[3] = (course, profile) => new SchoolRules(graduation, profile, (ko) => ko).key(course);
	return { graduation, offerings, key };
};

const sorted = (courses: Course[]) => courses.map((course) => JSON.stringify(Object.entries(course).filter(([, value]) => value !== undefined).sort())).sort();

const PROFILES: Record<string, SchoolProfile> = {
	snu: { year: 2024, department: 'cse', path: 'minor', second: 'stat' },
	yonsei: { year: 2026, department: 'business', path: 'single', second: '' },
	korea: { year: 2023, department: 'korean', path: 'double', second: 'computer' },
	sogang: { year: 2026, department: 'history', path: 'single', second: '' },
	gist: { year: 2023, department: 'ps', path: 'major', second: '' },
	inha: { year: 2022, department: 'computer', path: 'linked', second: 'linked-61' },
	pusan: { year: 2026, department: 'computer-engineering', path: 'minor', second: 'statistics' },
	ewha: { year: 2026, department: 'computer', path: 'single', second: '' },
	postech: { year: 2026, department: 'csed', path: 'double', second: 'phys' },
	sejong: { year: 2026, department: 'kor', path: 'single', second: '' },
	unist: { year: 2026, department: 'cse', path: 'single', second: '' },
	dnue: { year: 2026, department: 'computer', path: 'single', second: '' },
	kongju: { year: 2026, department: 'business', path: 'double', second: 'computer' },
	bnue: { year: 2026, department: 'math', path: 'single', second: '' },
	snue: { year: 2026, department: 'information', path: 'single', second: '' },
	jbu: { year: 2026, department: 'business', path: 'single', second: '' },
	koreatech: { year: 2026, department: 'energy', path: 'single', second: '' },
	cnue: { year: 2026, department: 'ethics', path: 'single', second: '' },
	cje: { year: 2026, department: 'math', path: 'single', second: '' }
};

for (const [id, profile] of Object.entries(PROFILES)) {
	test(`a plan of ${id} comes back from its link`, async () => {
		const { graduation, offerings, key } = read(id);
		// A valid plan can contain just one attempt per key, even when several codes share it.
		const first = new Map<string, Course>();
		for (const { semesters, ...offering } of offerings) {
			const course = { ...offering, semester: semesters[0] };
			const id = key(course, profile);
			if (!first.has(id)) first.set(id, course);
			if (first.size === 40) break;
		}
		const courses = [...first.values()].map((course, i) => ({ ...course, ...(i === 3 && { place: 'major.elective' }) }));
		const manual = { code: '', title: '교환학생 <b>과목</b>', type: '', credit: 3, au: 0, semester: '2023_1' };
		const plan: SchoolPlan = { profile, courses: [...courses, manual], ticks: ['thesis', '~major.required'] };
		const hash = await encodePlan(plan, offerings);
		const opened = await decodePlan(graduation, '#' + hash, offerings, key);
		assert.ok(opened);
		// Links sort what they list.
		assert.deepEqual({ ...opened, courses: sorted(opened.courses), ticks: opened.ticks?.toSorted() }, { profile, courses: sorted(plan.courses), ticks: plan.ticks?.toSorted(), missing: [] });
		assert.ok(hash.length < 900, `${hash.length} characters`);
		// Cut or changed, it opens nothing or a valid plan, but never fails.
		for (let i = 0; i < hash.length; i += 7) await decodePlan(graduation, hash.slice(0, i) + hash.slice(i + 1), offerings, key);
		assert.equal(await decodePlan(graduation, '', offerings, key), null);
	});
}

test('a link of another university opens nothing here', async () => {
	const [snu, korea] = [read('snu'), read('korea')];
	const hash = await encodePlan({ profile: PROFILES.snu, courses: [], ticks: [] }, snu.offerings);
	assert.equal(await decodePlan(korea.graduation, hash, korea.offerings, korea.key), null);
});
