import { restoreLectures } from '../core/lectures.ts';
import type { Catalog } from '../core/types.ts';
import { Saved } from '../state/storage.ts';
import { fromLecture } from './catalog.ts';
import { departments, minorPrograms, type Course, type Profile } from './model.ts';

export const storageKey = 'ttl-graduation-v1';
/** The planner knows KAIST's rules and imports KAIST's timetables. */
export const saved = new Saved('kaist');
export const years = Array.from({ length: 15 }, (_, i) => 2026 - i);

export interface Plan {
	profile: Profile;
	courses: Course[];
}

function validProfile(p: Profile) {
	return p && years.includes(p.year) && [1, 3].includes(p.term)
		&& Object.hasOwn(departments, p.major) && Object.hasOwn(departments, p.secondary)
		&& ['undecided', 'advanced', 'minor', 'double', 'flexible', 'ai', 'semiconductor'].includes(p.path)
		&& (p.minorProgram === undefined || (p.path === 'minor' && Object.hasOwn(minorPrograms, p.minorProgram)))
		&& (p.secondaryYear === undefined || years.includes(p.secondaryYear))
		&& (p.secondaryTerm === undefined || [1, 3].includes(p.secondaryTerm))
		&& typeof p.international === 'boolean' && typeof p.talent === 'boolean';
}

function validCourse(c: Course) {
	return c && typeof c.code === 'string' && !!c.code && typeof c.title === 'string'
		&& typeof c.type === 'string' && typeof c.semester === 'string' && /^\d{4}_[1-4]$/.test(c.semester)
		&& (c.preferredProgram === undefined || typeof c.preferredProgram === 'string')
		&& (c.old == null || typeof c.old === 'string')
		&& (c.subtitle == null || typeof c.subtitle === 'string') && (c.english == null || typeof c.english === 'string')
		&& Number.isFinite(c.credit) && c.credit >= 0 && Number.isFinite(c.au) && c.au >= 0;
}

export function validPlan(data: Plan) {
	return validProfile(data?.profile) && Array.isArray(data.courses) && data.courses.every(validCourse);
}

export function parsePlan(raw: string): Plan | null {
	try {
		const data = JSON.parse(raw);
		return validPlan(data) ? data : null;
	} catch {
		return null;
	}
}

/** Resolve the actual Korean section before importing from either timetable locale. */
export async function importTimetable(semester: string) {
	const timetable = saved.readCurrent(semester);
	if (!timetable.length) return [];
	const response = await fetch('/ko/result_' + semester + '.json');
	if (!response.ok) throw new Error('Could not read semester');
	const catalog: Catalog = await response.json();
	return restoreLectures(timetable, catalog.data).visible.flatMap(lecture => {
		const course = fromLecture(lecture, semester);
		return course ? [course] : [];
	});
}
