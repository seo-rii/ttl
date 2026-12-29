import { redirect } from '@sveltejs/kit';
import type { Rules } from '#lib/graduation/rules.ts';
import { loadGraduation } from '#schools';

export async function load({ parent }) {
	const { school } = await parent();
	// Those without a planner have a timetable.
	if (!school.graduation) redirect(307, `/${school.id}`);
	// Each page only loads the rules of its own university.
	if (school.id === 'kaist') return { rules: (await import('./kaist/rules.ts')).rules as Rules };
	const [{ schoolRules }, graduation] = await Promise.all([import('./others/rules.ts'), loadGraduation(school.id)]);
	return { rules: schoolRules(school, graduation) as Rules };
}
