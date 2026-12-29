import { pageUrl } from '#lib/core/links.ts';
import type { Catalog } from '#lib/core/types.ts';
import type { Course, Translate } from '#lib/graduation/model.ts';
import type { Counter, Rules } from '#lib/graduation/rules.ts';
import { SchoolRules, UNLISTED, type SchoolProfile, type SchoolReport } from '#lib/graduation/school/evaluate.ts';
import type { Graduation } from '#lib/graduation/school/format.ts';
import { listSchoolCourses } from '#lib/graduation/school/list.ts';
import { schoolProgress } from '#lib/graduation/school/progress.ts';
import { decodePlan, encodePlan } from '#lib/graduation/school/share.ts';
import { fromTimetable, parsePlan, pathsOf } from '#lib/graduation/school/storage.ts';
import { Saved } from '#lib/state/storage.ts';
import { catalogsOf, savedAs } from '#schools';
import type { School } from '#schools/school.ts';
import About from './About.svelte';
import Conditions from './Conditions.svelte';
import Notes from './Notes.svelte';
import Placement from './Placement.svelte';
import Settings from './Settings.svelte';

/** Hues of the requirements: one for each part of the major, and these in turn for the rest. */
const HUES: Record<string, number> = { 'major.required': 282, 'major.elective': 230, major: 258, second: 350 };
const REST = [62, 160, 326, 205, 120, 28, 302, 185, 45, 95];

interface SchoolCounter extends Counter<SchoolReport> {
	rules: SchoolRules;
}

/** The planner of a university whose requirements are in a file. */
export function schoolRules(school: School, graduation: Graduation): Rules<SchoolProfile, SchoolReport> & { graduation: Graduation } {
	const [first, last] = graduation.years;
	const department = Object.keys(graduation.departments).find((id) => !graduation.departments[id].secondOnly)!;
	const ids = [...new Set([...graduation.common, ...Object.values(graduation.colleges ?? {}).flatMap(({ cohorts }) => cohorts)]
		.flatMap(({ rows }) => rows.map(({ id }) => id)))];

	const longest = Math.max(...Object.values(graduation.departments).flatMap(({ cohorts }) => cohorts)
		.flatMap(({ rows = [] }) => rows.flatMap(({ all = [] }) => all.map(({ code = '' }) => code.length))));

	function count(profile: SchoolProfile, t: Translate): SchoolCounter {
		const rules = new SchoolRules(graduation, profile, t);
		const known = new Map<string, string>();
		const category = (course: Course) => {
			const key = [course.code, course.title, course.type, course.dept].join('|');
			const found = known.get(key) ?? rules.category(course);
			known.set(key, found);
			return found;
		};
		const { departments, paths } = graduation;
		const path = rules.text(paths[profile.path].name).replace(/\s*\(.*\)$/, '');
		const second = profile.second && profile.second !== UNLISTED ? rules.text(departments[profile.second].name) + ' ' : '';
		return {
			rules,
			report: (courses, ticks) => rules.evaluate({ courses, ticks }),
			progress: (report) => schoolProgress(report, t),
			list: (search) => listSchoolCourses(rules, category, search),
			key: (course) => rules.key(course),
			about: [t(`${profile.year}년 입학`, `${profile.year} entry`), rules.text(departments[profile.department].name), second + path],
			places: rules.places,
			keep(ticks, before) {
				const [now, then] = [rules.promises, (before as SchoolCounter).rules.promises];
				return ticks.filter((tick) => now.has(tick) && now.get(tick) === then.get(tick));
			}
		};
	}

	return {
		graduation,
		profile: { year: last, department, path: pathsOf(graduation, { department, year: last })[0], second: '' },
		entry: ({ year }) => year + '_1',
		years: Array.from({ length: last - first + 1 }, (_, i) => last - i),
		key: savedAs(school.id) + 'ttl-graduation-v1',
		saved: new Saved(school.id),
		count,
		hue: (id) => HUES[id] ?? REST[(ids.includes(id) ? ids.indexOf(id) : Array.from(id).reduce((sum, sign) => sum + sign.charCodeAt(0), 0)) % REST.length],
		canonical: (code) => code,
		varies: () => false,
		/** Without categories, the department says more than a year. */
		category({ type, dept = '' }) {
			return graduation.types.major.length ? [type.split('(')[0], [dept, type].filter(Boolean).join(' · ')] : [dept, dept];
		},
		codeWidth: longest > 9 ? longest * 8.5 + 8 : undefined,
		anyTerm: true,
		parse: (raw) => parsePlan(graduation, raw),
		write: ({ profile, courses, ticks }) => JSON.stringify({ profile, courses, ticks }),
		async import(term) {
			const timetable = this.saved.readCurrent(term);
			if (!timetable.length) return [];
			const response = await fetch(`${catalogsOf(school.id)}/ko/result_${term}.json`);
			if (!response.ok) throw new Error('Could not read semester');
			return fromTimetable(timetable, await response.json() as Catalog, term);
		},
		link: async (plan, offerings) => `${pageUrl(school.id, '/plan')}#${await encodePlan(plan, offerings)}`,
		open: (hash, offerings) => decodePlan(graduation, hash, offerings, (course, profile) => new SchoolRules(graduation, profile, (ko) => ko).key(course)),
		form: {
			hint: (t) => t('학점은 성적표 기준. 요건을 고르면 그 요건에 반영', 'Credits as on your transcript. Choose a requirement to count the course there'),
			types: () => graduation.types.major.length ? typesOf(graduation).map((value) => ({ value, label: value })) : [],
			type: graduation.types.major.at(-1) ?? '', units: false,
			tidy: (code) => code.toUpperCase()
		},
		parts: { Settings, Notes, Placement, placedBeside: true, About, Conditions }
	};
}

/** The categories that the requirements mention. */
function typesOf({ types, common, colleges = {}, departments }: Graduation) {
	const rows = [...common, ...Object.values(colleges).flatMap(({ cohorts }) => cohorts), ...Object.values(departments).flatMap(({ cohorts }) => cohorts)]
		.flatMap(({ rows = [] }) => rows);
	return [...new Set([...types.major, ...rows.flatMap(({ match, groups = [] }) => [match, ...groups.map(({ of }) => of)].flatMap((match) => match?.types ?? [])), '교양', '일반선택'])];
}
