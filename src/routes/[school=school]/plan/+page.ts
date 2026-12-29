import { error } from '@sveltejs/kit';
import type { Rules } from '#lib/graduation/rules.ts';
import { loadGraduation } from '#schools';

export async function load({ parent }) {
	const { school } = await parent();
	if (!school.graduation) error(404);
	// Each page only loads the rules of its own university.
	if (school.id === 'kaist') return { rules: (await import('./kaist/rules.ts')).rules as Rules };
	const [{ schoolRules }, graduation] = await Promise.all([import('./others/rules.ts'), loadGraduation(school.id)]);
	return { rules: schoolRules(school, graduation) as Rules };
}
