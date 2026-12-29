import { restoreLectures } from '../../core/lectures.ts';
import type { Catalog, Lecture } from '../../core/types.ts';
import type { Course } from '../model.ts';
import type { Plan } from '../rules.ts';
import { UNLISTED, type SchoolProfile } from './evaluate.ts';
import type { Graduation } from './format.ts';

export type SchoolPlan = Plan<SchoolProfile>;

/** A section of a catalog as a course of the planner. What only graduates take is left out. */
export function toCourse({ code, title, type = '', credit, dept }: Lecture, departments: Catalog['deptMap'], semester: string): Course | null {
	if (!code || !title || !Number.isFinite(credit) || /^대학원/.test(type)) return null;
	return { code, title, type, credit, au: 0, semester, dept: departments[dept ?? ''] };
}

/** The courses of a saved timetable, as the Korean catalog has them. */
export function fromTimetable(saved: Parameters<typeof restoreLectures>[0], catalog: Catalog, semester: string) {
	return restoreLectures(saved, catalog.data).visible.flatMap((lecture) => toCourse(lecture, catalog.deptMap, semester) ?? []);
}

/** The departments that the path takes as the second one. */
export function secondsOf({ paths, departments }: Graduation, { path: chosen, department: own }: Pick<SchoolProfile, 'path' | 'department'>) {
	const path = paths[chosen];
	if (!path?.second) return [];
	return Object.entries(departments).filter(([id, department]) => id !== own && (path.minor
		? department.cohorts.some((cohort) => cohort.asMinor) || !department.secondOnly
		: !!department.secondOnly === !!path.secondOnly)).map(([id]) => id);
}

/** The paths that a department offers to those admitted in a year. All of them if nothing is known about that. */
export function pathsOf({ paths, departments }: Graduation, { department, year }: Pick<SchoolProfile, 'department' | 'year'>) {
	const cohort = departments[department]?.cohorts.find(({ from, to }) => year >= from && year <= (to ?? Infinity));
	const offered = Object.keys(paths).filter((path) => !cohort || cohort.paths[path]);
	return offered.length ? offered : Object.keys(paths);
}

/** The nearest profile that these requirements know. */
export function tidyProfile(graduation: Graduation, { year, department, path, second }: SchoolProfile): SchoolProfile {
	const paths = pathsOf(graduation, { department, year });
	const chosen = paths.includes(path) ? path : paths[0];
	const seconds = secondsOf(graduation, { path: chosen, department });
	return { year, department, path: chosen, second: graduation.paths[chosen].second && (second === UNLISTED || seconds.includes(second)) ? second : '' };
}

function validProfile({ departments, paths, years: [first, last] }: Graduation, p: SchoolProfile) {
	return !!p && Number.isInteger(p.year) && p.year >= first && p.year <= last
		&& Object.hasOwn(departments, p.department) && !departments[p.department].secondOnly && Object.hasOwn(paths, p.path)
		&& (p.second === '' || p.second === UNLISTED || Object.hasOwn(departments, p.second));
}

const isText = (value: unknown) => typeof value === 'string';

function validCourse(c: Course) {
	return !!c && isText(c.code) && isText(c.title) && !!c.title && isText(c.type) && isText(c.semester) && /^20\d\d_[1-4]$/.test(c.semester)
		&& [c.english, c.dept, c.place].every((value) => value == null || isText(value)) && Number.isFinite(c.credit) && c.credit >= 0 && c.credit <= 66;
}

export function validPlan(graduation: Graduation, plan: SchoolPlan) {
	return validProfile(graduation, plan?.profile) && Array.isArray(plan.courses) && plan.courses.every(validCourse)
		&& (plan.ticks === undefined || (Array.isArray(plan.ticks) && plan.ticks.every(isText)));
}

export function parsePlan(graduation: Graduation, raw: string): SchoolPlan | null {
	try {
		const plan: SchoolPlan = JSON.parse(raw);
		if (!validPlan(graduation, plan)) return null;
		return { profile: tidyProfile(graduation, plan.profile), courses: plan.courses.map((course) => ({ ...course, au: 0 })), ticks: plan.ticks ?? [] };
	} catch {
		return null;
	}
}
